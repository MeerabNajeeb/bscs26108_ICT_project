"use strict";

(() => {
  const chatViewport = document.getElementById("chat");
  const emptyState = document.getElementById("empty-state");
  const chatForm = document.getElementById("chat-form");
  const messageInput = document.getElementById("message-input");
  const sendBtn = document.getElementById("send-btn");
  const newChatBtn = document.getElementById("new-chat-btn");
  const statusDot = document.getElementById("status-dot");
  const statusLabel = document.getElementById("status-label");

  let sessionId = createSessionId();
  let isSending = false;
  let activeController = null;

  function createSessionId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `session-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function formatTime(date = new Date()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function setBusyState(busy) {
    isSending = busy;
    sendBtn.disabled = busy || !messageInput.value.trim();
    statusDot.classList.toggle("is-busy", busy);
    statusLabel.textContent = busy ? "Thinking..." : "Ready";
  }

  function resizeTextarea() {
    messageInput.style.height = "auto";
    messageInput.style.height = `${Math.min(messageInput.scrollHeight, 140)}px`;
  }

  function scrollToBottom() {
    chatViewport.scrollTop = chatViewport.scrollHeight;
  }

  function hideEmptyState() {
    if (emptyState && !emptyState.hidden) {
      emptyState.hidden = true;
    }
  }

  function createMessageElement(text, role, isError = false) {
    const row = document.createElement("div");
    row.className = `message-row ${role}${isError ? " error" : ""}`;

    const meta = document.createElement("div");
    meta.className = "message-meta";

    const author = document.createElement("span");
    author.textContent = role === "user" ? "You" : "Assistant";

    const time = document.createElement("span");
    time.textContent = formatTime();

    meta.append(author, time);

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";
    bubble.textContent = text;

    row.append(meta, bubble);

    if (role === "bot" && !isError && text) {
      row.appendChild(createCopyAction(bubble));
    }

    return { row, bubble };
  }

  function createCopyAction(bubble) {
    const actions = document.createElement("div");
    actions.className = "message-actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn-copy";
    copyBtn.textContent = "Copy";

    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(bubble.textContent || "");
        copyBtn.textContent = "Copied";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1500);
      } catch {
        copyBtn.textContent = "Copy failed";
      }
    });

    actions.appendChild(copyBtn);
    return actions;
  }

  function appendTypingIndicator() {
    const row = document.createElement("div");
    row.className = "message-row bot";

    const meta = document.createElement("div");
    meta.className = "message-meta";
    const author = document.createElement("span");
    author.textContent = "Assistant";
    meta.appendChild(author);

    const bubble = document.createElement("div");
    bubble.className = "message-bubble";
    bubble.setAttribute("aria-label", "Assistant is thinking");

    const dots = document.createElement("div");
    dots.className = "typing-dots";
    for (let i = 0; i < 3; i += 1) {
      dots.appendChild(document.createElement("span"));
    }

    bubble.appendChild(dots);
    row.append(meta, bubble);
    chatViewport.appendChild(row);
    scrollToBottom();

    return row;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const message = messageInput.value.trim();
    if (!message || isSending) return;

    hideEmptyState();

    const { row: userRow } = createMessageElement(message, "user");
    chatViewport.appendChild(userRow);

    messageInput.value = "";
    resizeTextarea();
    setBusyState(true);

    const typingRow = appendTypingIndicator();
    activeController = new AbortController();
    const currentSessionId = sessionId;

    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          session_id: currentSessionId,
        }),
        signal: activeController.signal,
      });

      if (!response.ok) {
        throw new Error(`Server returned status ${response.status}`);
      }

      const data = await response.json();
      const answer = typeof data.answer === "string" && data.answer.trim()
        ? data.answer
        : "No response received.";

      typingRow.remove();
      const { row: botRow } = createMessageElement(answer, "bot");
      chatViewport.appendChild(botRow);
    } catch (error) {
      typingRow.remove();
      if (error.name !== "AbortError") {
        const { row: errorRow } = createMessageElement(
          `Unable to reach the assistant (${error.message}).`,
          "bot",
          true
        );
        chatViewport.appendChild(errorRow);
      }
    } finally {
      activeController = null;
      setBusyState(false);
      scrollToBottom();
      messageInput.focus();
    }
  }

  function resetChat() {
    if (activeController) {
      activeController.abort();
      activeController = null;
    }

    sessionId = createSessionId();

    const messages = chatViewport.querySelectorAll(".message-row");
    messages.forEach((node) => node.remove());

    if (emptyState) {
      emptyState.hidden = false;
    }

    messageInput.value = "";
    resizeTextarea();
    setBusyState(false);
    messageInput.focus();
  }

  messageInput.addEventListener("input", () => {
    resizeTextarea();
    sendBtn.disabled = isSending || !messageInput.value.trim();
  });

  messageInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      chatForm.requestSubmit();
    }
  });

  chatForm.addEventListener("submit", handleSubmit);
  newChatBtn.addEventListener("click", resetChat);

  setBusyState(false);
  messageInput.focus();
})();
