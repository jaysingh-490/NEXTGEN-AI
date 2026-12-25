
require("dotenv").config();

const express = require("express");
const path = require("path");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { GoogleGenAI } = require("@google/genai");
const nodemailer = require("nodemailer");

const app = express();
// CHAT HISTORY MODEL
const chatSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  message: {
    type: String,
    required: true
  },
  reply: {
    type: String,
    required: true
  }
}, {
  timestamps: true
});

const Chat = mongoose.model("Chat", chatSchema);
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "20kb" }));

// FRONTEND
app.use(express.static(__dirname));

// DATABASE
let dbConnected = false;

mongoose.connection.on("connected", () => {
  dbConnected = true;
  console.log("MongoDB Connected Successfully");
});

mongoose.connection.on("disconnected", () => {
  dbConnected = false;
  console.log("MongoDB Disconnected");
});

mongoose.connection.on("error", (error) => {
  console.error("MongoDB Error:", error.message);
});

if (process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI)
    .catch((error) => {
      console.error("Database connection failed:", error.message);
    });
} else {
  console.log("MONGODB_URI missing in .env");
}

// USER MODEL
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 60
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  }
}, {
  timestamps: true
});

const User = mongoose.model("User", userSchema);

// GEMINI AI
const gemini = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

// AUTH TOKEN
function createToken(user) {
  return jwt.sign(
    { userId: user._id },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

// AUTHENTICATION MIDDLEWARE
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Please login to continue."
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.userId;
    next();
 } catch (error) {
    console.error("JWT VERIFY ERROR:", error.message);

    return res.status(401).json({
      error: "Invalid or expired login session."
    });
  }
}

// LOGIN API
app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!dbConnected) {
      return res.status(503).json({
        error: "Database is not connected. Please try again."
      });
    }

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: "Email and password are required."
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(503).json({
        error: "Login security is not configured."
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const user = await User.findOne({ email: cleanEmail });

    if (!user) {
      return res.status(401).json({
        error: "Invalid email or password."
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        error: "Invalid email or password."
      });
    }

    const token = createToken(user);

    return res.json({
      success: true,
      message: "Login successful!",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt
      }
    });

  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      error: "Unable to login. Please try again."
    });
  }
});

// SIGNUP API
app.post("/api/auth/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!dbConnected) {
      return res.status(503).json({
        error: "Database is not connected. Please try again."
      });
    }

    if (!name || !email || !password) {
      return res.status(400).json({
        error: "Name, email and password are required."
      });
    }

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        error: "Invalid input."
      });
    }

    if (name.trim().length < 2 || name.trim().length > 60) {
      return res.status(400).json({
        error: "Name must be between 2 and 60 characters."
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        error: "Please enter a valid email address."
      });
    }

    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({
        error: "Password must be between 8 and 72 characters."
      });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(503).json({
        error: "Login security is not configured."
      });
    }

    const existingUser = await User.findOne({ email: cleanEmail });

    if (existingUser) {
      return res.status(409).json({
        error: "An account with this email already exists."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: cleanEmail,
      password: hashedPassword
    });

    const token = createToken(user);

    res.status(201).json({
      success: true,
      message: "Account created successfully!",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt
      }
    });

  } catch (error) {
    console.error("Signup error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        error: "This email is already registered."
      });
    }

    res.status(500).json({
      error: "Unable to create account. Please try again."
    });
  }
});
console.log("CHAT HISTORY ROUTE LOADED");
// GET CHAT HISTORY
app.get("/api/ai/history", verifyToken, async (req, res) => {
  try {
    const chats = await Chat.find({
      userId: req.userId
    })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      success: true,
      chats
    });

  } catch (error) {
    console.error("Chat history error:", error);

    res.status(500).json({
      error: "Could not load chat history."
    });
  }
});


// USER PROFILE API
app.get("/api/auth/profile", verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select("-password");

    if (!user) {
      return res.status(404).json({
        error: "User not found."
      });
    }

    res.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt
      }
    });

  } catch (error) {
    console.error("Profile error:", error);

    res.status(500).json({
      error: "Unable to load profile."
    });
  }
});

// UPDATE PROFILE API
app.put("/api/auth/profile", verifyToken, async (req, res) => {
  try {
    const { name } = req.body;

    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 60) {
      return res.status(400).json({
        error: "Name must be between 2 and 60 characters."
      });
    }

    const user = await User.findByIdAndUpdate(
      req.userId,
      { name: name.trim() },
      { new: true, runValidators: true }
    ).select("-password");

    if (!user) {
      return res.status(404).json({
        error: "User not found."
      });
    }

    res.json({
      success: true,
      message: "Profile updated successfully!",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        createdAt: user.createdAt
      }
    });

  } catch (error) {
    console.error("Profile update error:", error);

    res.status(500).json({
      error: "Unable to update profile."
    });
  }
});

// CHANGE PASSWORD API
app.put("/api/auth/change-password", verifyToken, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword ||
      !newPassword
    ) {
      return res.status(400).json({
        error: "Both passwords are required."
      });
    }

    if (newPassword.length < 8 || newPassword.length > 72) {
      return res.status(400).json({
        error: "New password must be 8 to 72 characters."
      });
    }

    const user = await User.findById(req.userId);

    if (!user) {
      return res.status(404).json({
        error: "User not found."
      });
    }

    const passwordMatches = await bcrypt.compare(
      currentPassword,
      user.password
    );

    if (!passwordMatches) {
      return res.status(401).json({
        error: "Current password is incorrect."
      });
    }

    user.password = await bcrypt.hash(newPassword, 12);
    await user.save();

    res.json({
      success: true,
      message: "Password changed successfully!"
    });

  } catch (error) {
    console.error("Password change error:", error);

    res.status(500).json({
      error: "Unable to change password."
    });
  }
});

// HEALTH CHECK
app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    project: "NEXTGEN AI",
    aiConfigured: Boolean(gemini),
    aiProvider: "Google Gemini",
    databaseConnected: dbConnected
  });
});

// SAMPLE JOBS
const jobs = [
  {
    id: "job-1",
    title: "Frontend Developer",
    company: "Digital Studio",
    location: "Remote",
    type: "Full-time",
    salary: "₹4–8 LPA",
    initials: "DS"
  },
  {
    id: "job-2",
    title: "UI/UX Designer",
    company: "Creative Labs",
    location: "Hybrid",
    type: "Full-time",
    salary: "₹3–6 LPA",
    initials: "CL"
  },
  {
    id: "job-3",
    title: "AI Research Intern",
    company: "Future Systems",
    location: "Remote",
    type: "Internship",
    salary: "₹15–25K/mo",
    initials: "FS"
  },
  {
    id: "job-4",
    title: "Backend Developer",
    company: "Cloud Works",
    location: "On-site",
    type: "Full-time",
    salary: "₹5–9 LPA",
    initials: "CW"
  },
  {
    id: "job-5",
    title: "Product Designer",
    company: "Pixel House",
    location: "Remote",
    type: "Contract",
    salary: "₹4–7 LPA",
    initials: "PH"
  },
  {
    id: "job-6",
    title: "Data Analyst",
    company: "Insight Point",
    location: "Hybrid",
    type: "Full-time",
    salary: "₹3–6 LPA",
    initials: "IP"
  }
];

// JOBS API
app.get("/api/jobs", (req, res) => {
  res.json({
    success: true,
    count: jobs.length,
    jobs
  });
});

// GEMINI CHAT API
app.post("/api/ai", verifyToken, async (req, res) => {
  try {
    const message = req.body.message;

    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        error: "Please enter a valid message."
      });
    }

    if (message.length > 1500) {
      return res.status(400).json({
        error: "Message is too long."
      });
    }

    if (!gemini) {
      return res.status(503).json({
        error: "Gemini API key is missing."
      });
    }

    const response = await gemini.models.generateContent({
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      contents: message,
      config: {
        systemInstruction: `
You are NEXTGEN AI, a friendly career and productivity assistant.
Help users with resumes, interviews, skills, careers,
productivity, coding and projects.
Give clear, practical answers.
If the user writes in Hindi or Hinglish,
respond in the same language.
`
      }
    });

    const reply = response.text;

    if (!reply) {
      return res.status(502).json({
        error: "Gemini returned an empty response."
      });
    }

   await Chat.create({
  userId: req.userId,
  message: message.trim(),
  reply
});

res.json({
  success: true,
  reply
});

  } catch (error) {
    console.error("Gemini AI request failed:", error);
    console.error("FULL GEMINI ERROR:", error.message);

    res.status(500).json({
      error: "Gemini AI could not process your request."
    });
  }
});

// UNKNOWN API ROUTES
app.use("/api", (req, res) => {
  res.status(404).json({
    error: "API endpoint not found."
  });
});

// START SERVER
app.listen(PORT, () => {
  console.log("------------------------------------");
  console.log("       NEXTGEN AI SERVER");
  console.log("------------------------------------");
  console.log(`Website: http://localhost:${PORT}`);
  console.log(`API:     http://localhost:${PORT}/api/health`);
  console.log(`AI:      ${gemini ? "Gemini Configured" : "Not configured"}`);
  console.log("Database: Connecting...");
  console.log("------------------------------------");
});
