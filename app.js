const API_BASE = "/api";

/* USER PROFILE */

async function loadUserProfile() {
  const token = localStorage.getItem("nextgenToken");
  const navActions = document.querySelector(".nav-actions");

  if (!token || !navActions) return;

  try {
    const response = await fetch(`${API_BASE}/auth/profile`, {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });

    const data = await response.json();

    if (!response.ok) {
      localStorage.removeItem("nextgenToken");
      localStorage.removeItem("nextgenUser");
      location.reload();
      return;
    }

    const user = data.user;

    localStorage.setItem("nextgenUser", JSON.stringify(user));

    const welcome = document.createElement("span");
    welcome.className = "nav-login";
    welcome.textContent = `Welcome, ${user.name}`;

    const logout = document.createElement("button");
    logout.className = "nav-cta";
    logout.id = "logoutBtn";
    logout.textContent = "Logout ↗";

    logout.addEventListener("click", () => {
      localStorage.removeItem("nextgenToken");
      localStorage.removeItem("nextgenUser");
      location.reload();
    });

    navActions.replaceChildren(welcome, logout);

  } catch (error) {
    console.error("Profile loading error:", error);
    showToast("Unable to load your profile.");
  }
}

const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const chatMessages = document.getElementById("chatMessages");
const sendButton = document.getElementById("sendButton");
const jobsGrid = document.getElementById("jobsGrid");
const toast = document.getElementById("toast");

let toastTimer;

/* TOAST MESSAGE */

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 2800);
}

/* CHAT MESSAGE */

function addMessage(text, type) {
  const wrapper = document.createElement("div");
  wrapper.className = `message ${type === "user" ? "user-message" : "assistant-message"}`;

  if (type !== "user") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "✦";
    wrapper.appendChild(avatar);
  }

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.textContent = text;

  wrapper.appendChild(bubble);
  chatMessages.appendChild(wrapper);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function showTyping() {
  const typing = document.createElement("div");
  typing.className = "typing";
  typing.id = "typingIndicator";
  typing.textContent = "NEXTGEN AI is thinking...";
  chatMessages.appendChild(typing);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function removeTyping() {
  document.getElementById("typingIndicator")?.remove();
}

/* SEND MESSAGE TO BACKEND */

async function sendMessage(message) {
  const cleanMessage = message.trim();

  if (!cleanMessage) return;

  addMessage(cleanMessage, "user");
  chatInput.value = "";
  sendButton.disabled = true;
  showTyping();

 try {
  const response = await fetch(`${API_BASE}/ai`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${localStorage.getItem("nextgenToken")}`
    },
    body: JSON.stringify({
      message: cleanMessage
    })
  });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to get a response.");
    }

    removeTyping();
    addMessage(data.reply || "I couldn't generate a response. Please try again.", "assistant");

  } catch (error) {
    removeTyping();

    addMessage(
      "I couldn't connect to the AI service. Please check that the backend server is running and try again.",
      "assistant"
    );

    console.error("AI error:", error);
  } finally {
    sendButton.disabled = false;
    chatInput.focus();
  }
}
/* LOAD SAVED CHAT HISTORY */

async function loadChatHistory() {
  const token = localStorage.getItem("nextgenToken");

  if (!token || !chatMessages) return;

  try {
    const response = await fetch(`${API_BASE}/ai/history`, {
      headers: {
        "Authorization": `Bearer ${token}`
      }
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "History could not load.");
    }

    if (data.chats && data.chats.length > 0) {
      chatMessages.innerHTML = "";

      data.chats.reverse().forEach((chat) => {
        addMessage(chat.message, "user");
        addMessage(chat.reply, "assistant");
      });
    }

  } catch (error) {
    console.error("Chat history error:", error);
  }
}
chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(chatInput.value);
});

/* SUGGESTED PROMPTS */

document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => {
    sendMessage(button.dataset.prompt);
  });
});

/* CLEAR CHAT */

document.getElementById("clearChat").addEventListener("click", () => {
  chatMessages.innerHTML = "";

  addMessage(
    "Conversation cleared! What would you like to work on today?",
    "assistant"
  );

  showToast("Conversation cleared");
});

/* SAMPLE JOBS */

const fallbackJobs = [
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

function getSavedJobs() {
  try {
    return JSON.parse(localStorage.getItem("nextgen-saved-jobs")) || [];
  } catch {
    return [];
  }
}

function saveJobs(ids) {
  localStorage.setItem("nextgen-saved-jobs", JSON.stringify(ids));
}

function createJobCard(job, savedIds) {
  const isSaved = savedIds.includes(String(job.id));

  const card = document.createElement("article");
  card.className = "job-card";

  const top = document.createElement("div");
  top.className = "job-top";

  const mark = document.createElement("div");
  mark.className = "company-mark";
  mark.textContent = job.initials || job.company.slice(0, 2).toUpperCase();

  const type = document.createElement("span");
  type.className = "job-type";
  type.textContent = job.type;

  top.append(mark, type);

  const title = document.createElement("h3");
  title.textContent = job.title;

  const company = document.createElement("p");
  company.className = "job-company";
  company.textContent = job.company;

  const meta = document.createElement("div");
  meta.className = "job-meta";

  [job.location, "Example listing"].forEach((value) => {
    const item = document.createElement("span");
    item.textContent = value;
    meta.appendChild(item);
  });

  const bottom = document.createElement("div");
  bottom.className = "job-bottom";

  const salary = document.createElement("span");
  salary.className = "job-salary";
  salary.textContent = job.salary;

  const saveButton = document.createElement("button");
  saveButton.className = `save-job ${isSaved ? "saved" : ""}`;
  saveButton.textContent = isSaved ? "♥ Saved" : "♡ Save";

  saveButton.addEventListener("click", () => {
    let current = getSavedJobs();
    const id = String(job.id);

    if (current.includes(id)) {
      current = current.filter((item) => item !== id);
      showToast("Job removed from saved list");
    } else {
      current.push(id);
      showToast("Job saved successfully");
    }

    saveJobs(current);
    renderJobs(window.nextgenJobs || fallbackJobs);
  });

  bottom.append(salary, saveButton);
  card.append(top, title, company, meta, bottom);

  return card;
}

function renderJobs(jobs) {
  const savedIds = getSavedJobs();
  jobsGrid.innerHTML = "";

  jobs.forEach((job) => {
    jobsGrid.appendChild(createJobCard(job, savedIds));
  });
}

async function loadJobs() {
  try {
    const response = await fetch(`${API_BASE}/jobs`);

    if (!response.ok) throw new Error("Jobs could not be loaded");

    const data = await response.json();
    window.nextgenJobs = data.jobs;
    renderJobs(data.jobs);

  } catch (error) {
    console.warn("Using example jobs:", error);
    window.nextgenJobs = fallbackJobs;
    renderJobs(fallbackJobs);
  }
}

/* MOBILE MENU */

const menuToggle = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");

menuToggle.addEventListener("click", () => {
  navLinks.classList.toggle("open");
});

navLinks.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    navLinks.classList.remove("open");
  });
});

/* SCROLL REVEAL */

const revealObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      entry.target.classList.add("visible");
      revealObserver.unobserve(entry.target);
    }
  });
}, {
  threshold: 0.12
});

document.querySelectorAll(".reveal").forEach((element) => {
  revealObserver.observe(element);
});

/* ACTIVE NAV LINK */

const sections = document.querySelectorAll("main section[id]");
const navItems = document.querySelectorAll(".nav-links a");

const sectionObserver = new IntersectionObserver((entries) => {
  entries.forEach((entry) => {
    if (entry.isIntersecting) {
      navItems.forEach((link) => {
        link.classList.toggle(
          "active",
          link.getAttribute("href") === `#${entry.target.id}`
        );
      });
    }
  });
}, {
  rootMargin: "-35% 0px -55% 0px"
});

sections.forEach((section) => sectionObserver.observe(section));

/* FOOTER YEAR */

document.getElementById("currentYear").textContent = new Date().getFullYear();

/* START */

loadJobs();
loadUserProfile();
loadChatHistory();
// NEXTGEN AI INTRO CONTROLLER

document.addEventListener("DOMContentLoaded", () => {
  const intro = document.getElementById("introScreen");
  const skip = document.getElementById("skipIntro");

  if (!intro) return;

  document.body.style.overflow = "hidden";

  function closeIntro() {
    intro.classList.add("hide-intro");
    document.body.style.overflow = "";
  }

  const timer = setTimeout(closeIntro, 3000);

  if (skip) {
    skip.addEventListener("click", () => {
      clearTimeout(timer);
      closeIntro();
    });
  }
});