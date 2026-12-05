
const chatFiles = document.getElementById("chatFiles");
const fileStatus = document.getElementById("fileStatus");
const results = document.getElementById("results");
const startOver = document.getElementById("startOver");
// Participants in this conversation
const MY_NAME = "lǝnuɐɯɯƎ";
const OTHER_NAME = "Adenike 🥰🥰";
const CONVERSATION_GAP = 6 * 60 * 60 * 1000;

chatFiles.addEventListener("change", handleFiles);
startOver.addEventListener("click", resetApp);

// Words that should not dominate the word statistics
const stopWords = new Set([
  "the", "and", "you", "that", "for", "are", "was", "but",
  "with", "this", "have", "your", "what", "how", "when",
  "from", "they", "them", "then", "there", "their", "will",
  "would", "could", "should", "about", "just", "like", "know",
  "yeah", "yes", "not", "can", "get", "got", "its", "it's",
  "lol", "okay", "ok", "me", "my", "i", "we", "to", "of",
  "in", "on", "it", "is", "be", "so", "do", "at", "as",
  "a", "an", "he", "she", "his", "her", "him", "our",
  "if", "or", "no", "oh", "all", "up", "out", "im",
  "i'm", "u", "ur", "na", "abi", "sha"
]);

async function handleFiles(event) {
  const files = Array.from(event.target.files || []);

  if (!files.length) return;

  const invalidFiles = files.filter(
    file => !file.name.toLowerCase().endsWith(".txt")
  );

  if (invalidFiles.length) {
    fileStatus.textContent = "Please select WhatsApp .txt files only.";
    return;
  }

  fileStatus.textContent = `Reading ${files.length} chat file(s)...`;

  try {
    const chats = await Promise.all(
      files.map(async file => ({
        name: getChatName(file.name),
        text: await file.text()
      }))
    );

    const allMessages = [];

    chats.forEach(chat => {
      const messages = parseChat(chat.text, chat.name);
      allMessages.push(...messages);
    });

    if (!allMessages.length) {
      fileStatus.textContent =
        "No messages found. Please check that this is a valid WhatsApp export.";
      return;
    }

    fileStatus.textContent =
      `Successfully analysed ${files.length} chat file(s)!`;

    analyseChats(allMessages, chats.length);

  } catch (error) {
    console.error(error);
    fileStatus.textContent =
      "Something went wrong while reading your files. Please try again.";
  }
}

// Get the contact name from the exported filename
function getChatName(filename) {
  return filename
    .replace(/\.txt$/i, "")
    .replace(/^WhatsApp Chat with /i, "")
    .replace(/^WhatsApp Chat - /i, "")
    .trim() || "Unknown chat";
}

// Convert WhatsApp date and time into a JavaScript Date
function parseDate(dateString, timeString) {
  const parts = dateString.split(/[\/.-]/).map(Number);

  if (parts.length !== 3) return null;

  let [day, month, year] = parts;

  // Nigerian WhatsApp exports commonly use DD/MM/YY
  if (day <= 12 && month > 12) {
    [day, month] = [month, day];
  }

  if (year < 100) {
    year += year >= 70 ? 1900 : 2000;
  }

  const timeMatch = timeString.match(
    /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i
  );

  if (!timeMatch) return null;

  let hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const period = timeMatch[3]?.toUpperCase();

  if (period === "PM" && hour < 12) hour += 12;
  if (period === "AM" && hour === 12) hour = 0;

  const date = new Date(year, month - 1, day, hour, minute);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

// Read messages from WhatsApp's exported text format
function parseChat(text, chatName) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);

  const messages = [];
  let currentMessage = null;

  // Supports common Android and iPhone export formats
  const messagePattern =
    /^\[?(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)\]?\s*(?:-\s*)?(.+?):\s([\s\S]*)$/i;

  for (const line of lines) {
    const match = line.match(messagePattern);

    if (match) {
      const [, dateString, timeString, sender, messageText] = match;
      const date = parseDate(dateString, timeString);

      if (!date) {
        currentMessage = null;
        continue;
      }

      currentMessage = {
        date,
        sender: sender.trim(),
        text: messageText.trim(),
        chatName
      };

      messages.push(currentMessage);

    } else if (currentMessage) {
      // WhatsApp sometimes splits one message across several lines
      currentMessage.text += "\n" + line;
    }
  }

  return messages;
}

// Identify which participant sent a message
function identifyPerson(sender) {
  const name = sender.trim().toLocaleLowerCase();

  if (name === MY_NAME.toLocaleLowerCase()) return "me";
  if (name === OTHER_NAME.toLocaleLowerCase()) return "her";

  return null;
}

// Format response time
function formatDuration(milliseconds) {
  const minutes = Math.round(milliseconds / 60000);

  if (minutes < 1) return "Less than 1 min";

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  if (hours === 0) return `${minutes} min`;

  if (remainingMinutes === 0) return `${hours}h`;

  return `${hours}h ${remainingMinutes}m`;
}

// Find the winner of a statistic
function getLeader(counts) {
  if (counts.me === counts.her) return "It's a tie";
  return counts.me > counts.her ? "Emmanuel" : "Adenike";
}

// Analyse conversation behaviour
function analyseConversation(messages) {
  const sorted = [...messages].sort(
    (a, b) => a.date - b.date
  );

  const stats = {
    conversations: { me: 0, her: 0 },
    daily: { me: 0, her: 0 },
    morning: { me: 0, her: 0 },
    replies: { me: [], her: [] }
  };

  const dailyFirst = new Map();
  const morningFirst = new Map();

  // Remove messages from unknown senders
  const validMessages = sorted
    .map(message => ({
      ...message,
      person: identifyPerson(message.sender)
    }))
    .filter(message => message.person);

  // Count conversations and response times
  for (let i = 0; i < validMessages.length; i++) {
    const current = validMessages[i];
    const previous = validMessages[i - 1];

    // A new conversation starts after 6 hours of silence
    if (
      !previous ||
      current.date - previous.date >= CONVERSATION_GAP
    ) {
      stats.conversations[current.person]++;
    }

    // Measure replies when the sender changes
    if (previous && current.person !== previous.person) {
      const difference = current.date - previous.date;

      // Ignore gaps longer than 24 hours
      if (difference >= 0 && difference <= 86400000) {
        stats.replies[current.person].push(difference);
      }
    }

    // First message of each calendar day
    const dateKey = [
      current.date.getFullYear(),
      current.date.getMonth(),
      current.date.getDate()
    ].join("-");

    if (!dailyFirst.has(dateKey)) {
      dailyFirst.set(dateKey, current.person);
    }

    // First message during the morning window
    const hour = current.date.getHours();

    if (hour >= 5 && hour < 12 && !morningFirst.has(dateKey)) {
      morningFirst.set(dateKey, current.person);
    }
  }

  // Count daily initiators
  dailyFirst.forEach(person => {
    stats.daily[person]++;
  });

  // Count morning initiators
  morningFirst.forEach(person => {
    stats.morning[person]++;
  });

  return stats;
}

// Calculate average reply time
function averageReply(times) {
  if (!times.length) return null;

  return times.reduce((total, time) => total + time, 0)
    / times.length;
}

// Display conversation statistics
function renderConversationInsights(messages) {
  const stats = analyseConversation(messages);

  const conversationTotal =
    stats.conversations.me + stats.conversations.her;

  const morningTotal =
    stats.morning.me + stats.morning.her;

  const dailyTotal =
    stats.daily.me + stats.daily.her;

  const myAverage = averageReply(stats.replies.me);
  const herAverage = averageReply(stats.replies.her);

  // Conversation initiator
  document.getElementById("conversationLeader").textContent =
    getLeader(stats.conversations);

  document.getElementById("conversationBreakdown").textContent =
    `Emmanuel: ${stats.conversations.me} (${conversationTotal ? Math.round(stats.conversations.me / conversationTotal * 100) : 0}%) · Adenike: ${stats.conversations.her} (${conversationTotal ? Math.round(stats.conversations.her / conversationTotal * 100) : 0}%)`;

  // Morning initiator
  document.getElementById("morningLeader").textContent =
    getLeader(stats.morning);

  document.getElementById("morningBreakdown").textContent =
    `Emmanuel: ${stats.morning.me} · Adenike: ${stats.morning.her} · ${morningTotal} mornings analysed`;

  // Daily initiator
  document.getElementById("dailyLeader").textContent =
    getLeader(stats.daily);

  document.getElementById("dailyBreakdown").textContent =
    `Emmanuel: ${stats.daily.me} · Adenike: ${stats.daily.her} · ${dailyTotal} days analysed`;

  // Reply speed
  const replyLeader = document.getElementById("replyLeader");
  const replyBreakdown = document.getElementById("replyBreakdown");

  if (myAverage === null && herAverage === null) {
    replyLeader.textContent = "Not enough data";
    replyBreakdown.textContent = "No qualifying replies found";
  } else if (myAverage === null || herAverage === null) {
    replyLeader.textContent = "Incomplete data";
    replyBreakdown.textContent =
      `Emmanuel: ${myAverage === null ? "—" : formatDuration(myAverage)} · Adenike: ${herAverage === null ? "—" : formatDuration(herAverage)}`;
  } else {
    replyLeader.textContent =
      myAverage === herAverage
        ? "It's a tie"
        : myAverage < herAverage
          ? "Emmanuel"
          : "Adenike";

    replyBreakdown.textContent =
      `Emmanuel: ${formatDuration(myAverage)} · Adenike: ${formatDuration(herAverage)}`;
  }
}

// Main analysis function
function analyseChats(messages, fileCount) {
  const totalMessages = messages.length;

  const chatCounts = {};
  const emojiCounts = {};
  const dayCounts = {};
  const hourCounts = Array(24).fill(0);
  const wordCounts = {};
renderConversationInsights(messages);
  messages.forEach(message => {
    const chat = message.chatName;

    chatCounts[chat] = (chatCounts[chat] || 0) + 1;

    // Count messages by date
    const dateKey = [
      message.date.getFullYear(),
      String(message.date.getMonth() + 1).padStart(2, "0"),
      String(message.date.getDate()).padStart(2, "0")
    ].join("-");

    dayCounts[dateKey] = (dayCounts[dateKey] || 0) + 1;

    // Count messages by hour
    hourCounts[message.date.getHours()]++;

    // Count emojis
    const emojis = message.text.match(
      /\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*/gu
    ) || [];

    emojis.forEach(emoji => {
      emojiCounts[emoji] = (emojiCounts[emoji] || 0) + 1;
    });

    // Count useful words
    const words = message.text.toLowerCase().match(
      /[\p{L}\p{N}']+/gu
    ) || [];

    words.forEach(word => {
      if (word.length < 3 || stopWords.has(word)) return;

      wordCounts[word] = (wordCounts[word] || 0) + 1;
    });
  });

  const topChat = getTopEntry(chatCounts);
  const topEmoji = getTopEntry(emojiCounts);
  const busyDay = getTopEntry(dayCounts);

  // Update main statistics
  document.getElementById("totalMessages").textContent =
    totalMessages.toLocaleString();

  document.getElementById("topPerson").textContent =
    topChat?.[0] || "—";

  document.getElementById("topPersonCount").textContent =
    topChat ? `${topChat[1].toLocaleString()} messages in this chat` : "No data";

  document.getElementById("topEmoji").textContent =
    topEmoji?.[0] || "—";

  document.getElementById("topEmojiCount").textContent =
    topEmoji ? `${topEmoji[1].toLocaleString()} uses` : "No emojis found";

  document.getElementById("busyDay").textContent =
    busyDay
      ? formatDate(busyDay[0])
      : "—";

  document.getElementById("busyDayCount").textContent =
    busyDay
      ? `${busyDay[1].toLocaleString()} messages`
      : "No data";

  renderPeople(chatCounts);
  renderHours(hourCounts);
  renderWords(wordCounts);

  document.getElementById("fileSummary").textContent =
    `Analysed ${fileCount} chat file(s) and ${totalMessages.toLocaleString()} messages. Your chats were processed locally in your browser.`;

  results.classList.remove("hidden");

  results.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

// Get the highest-count item
function getTopEntry(object) {
  const entries = Object.entries(object);

  if (!entries.length) return null;

  return entries.sort((a, b) => b[1] - a[1])[0];
}

// Format dates nicely
function formatDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString(
    "en-US",
    {
      day: "numeric",
      month: "short"
    }
  );
}

// Display most active chats
function renderPeople(chatCounts) {
  const container = document.getElementById("peopleList");
  container.replaceChildren();

  const people = Object.entries(chatCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7);

  const max = people[0]?.[1] || 1;

  people.forEach(([name, count], index) => {
    const item = document.createElement("div");
    item.className = "rank-item";

    const info = document.createElement("div");
    info.className = "rank-info";

    const personName = document.createElement("span");
    personName.textContent = `${index + 1}. ${name}`;

    const personCount = document.createElement("span");
    personCount.textContent = count.toLocaleString();

    const bar = document.createElement("div");
    bar.className = "rank-bar";

    const fill = document.createElement("div");
    fill.className = "rank-fill";
    fill.style.width = `${(count / max) * 100}%`;

    bar.appendChild(fill);
    info.append(personName, personCount);
    item.append(info, bar);
    container.appendChild(item);
  });
}

// Display activity by hour
function renderHours(hourCounts) {
  const container = document.getElementById("hourChart");
  container.replaceChildren();

  const max = Math.max(...hourCounts, 1);

  hourCounts.forEach((count, hour) => {
    const column = document.createElement("div");
    column.className = "hour-column";

    const bar = document.createElement("div");
    bar.className = "hour-bar";
    bar.style.height = `${Math.max((count / max) * 100, 2)}%`;
    bar.title = `${hour}:00 — ${count} messages`;

    const label = document.createElement("span");
    label.className = "hour-label";

    if (hour % 3 === 0) {
      label.textContent = hour === 0
        ? "12a"
        : hour < 12
          ? `${hour}a`
          : hour === 12
            ? "12p"
            : `${hour - 12}p`;
    }

    column.append(bar, label);
    container.appendChild(column);
  });
}

// Display most-used words
function renderWords(wordCounts) {
  const container = document.getElementById("wordCloud");
  container.replaceChildren();

  const words = Object.entries(wordCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25);

  if (!words.length) {
    container.textContent = "Not enough text to identify popular words.";
    return;
  }

  const max = words[0][1];

  words.forEach(([word, count]) => {
    const tag = document.createElement("span");
    tag.className = "word-tag";
    tag.textContent = word;
    tag.title = `${count} uses`;

    const size = 0.85 + (count / max) * 1.1;
    tag.style.fontSize = `${size}rem`;

    container.appendChild(tag);
  });
}

// Reset everything
function resetApp() {
  chatFiles.value = "";
  fileStatus.textContent = "No files selected yet";

  results.classList.add("hidden");

  document.getElementById("totalMessages").textContent = "0";
  document.getElementById("topPerson").textContent = "—";
  document.getElementById("topEmoji").textContent = "—";
  document.getElementById("busyDay").textContent = "—";

  document.getElementById("peopleList").replaceChildren();
  document.getElementById("hourChart").replaceChildren();
  document.getElementById("wordCloud").replaceChildren();
  // Reset conversation intelligence
[
  "conversationLeader",
  "morningLeader",
  "dailyLeader",
  "replyLeader"
].forEach(id => {
  document.getElementById(id).textContent = "—";
});

[
  "conversationBreakdown",
  "morningBreakdown",
  "dailyBreakdown",
  "replyBreakdown"
].forEach(id => {
  document.getElementById(id).textContent = "";
});

  document.getElementById("home").scrollIntoView({
    behavior: "smooth"
  });
}
