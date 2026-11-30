// Addyy's helper chat. Answers common questions from the list below.
// To change an answer, edit the text. To add a topic, add one more item to TOPICS.
(function () {
  var WHATSAPP = "https://wa.me/923133637863?text=" + encodeURIComponent("Hi, I have a question about a shoot.");

  var TOPICS = [
    {
      chip: "Prices",
      words: ["price", "prices", "cost", "rate", "rates", "charge", "charges", "package", "packages", "how much", "quote", "budget", "paisa", "qeemat"],
      answer: "Prices depend on the event, how many days it runs and whether you want photos, a film or both. Send us the date, the city and what you have in mind on WhatsApp, and we will reply with a quote.",
      whatsapp: true
    },
    {
      chip: "Book a date",
      words: ["book", "booking", "available", "availability", "date", "reserve", "hire", "schedule"],
      answer: "The easiest way is the booking form on this page. Fill in your name, the shoot, the date and the city, and it opens WhatsApp with everything filled in. We reply with availability.",
      link: { text: "Go to the booking form", href: "#contact" }
    },
    {
      chip: "Where we shoot",
      words: ["where", "city", "cities", "location", "locations", "area", "travel", "outside", "lahore", "karachi", "hyderabad", "sukkur", "dadu", "islamabad", "multan", "peshawar", "quetta", "faisalabad", "accommodation", "hotel", "food"],
      answer: "We shoot across Karachi, Hyderabad, Dadu, Sukkur and Islamabad. For any other city in Pakistan we can travel too, as long as accommodation and food are arranged.",
      whatsapp: true
    },
    {
      chip: "What we shoot",
      words: ["shoot", "service", "services", "wedding", "mayoon", "mehndi", "nikkah", "barat", "walima", "birthday", "kids", "portrait", "portraits", "event", "party", "commercial", "food", "product", "film", "films", "video", "nature"],
      answer: "We photograph and film weddings (mayoon, mehndi, nikkah, barat, walima), birthdays and kids, portraits, events and parties, commercial and food styling, and nature and travel.",
      link: { text: "See the gallery", href: "#services" }
    },
    {
      chip: "Contact",
      words: ["contact", "whatsapp", "call", "phone", "number", "email", "mail", "instagram", "reach", "talk"],
      answer: "WhatsApp or call: +92 313 3637863. Email: addyysclick@gmail.com. Instagram: @addyysclick.",
      whatsapp: true
    },
    {
      chip: "Who is Adnan?",
      words: ["adnan", "founder", "owner", "who", "about", "team"],
      answer: "Adnan Ali Soomro founded Addyy's Click & Films. He shoots weddings, birthdays, events and commercial work across Sindh, Karachi and Islamabad.",
      link: { text: "Read about Adnan", href: "#about" }
    }
  ];

  var GREETING = "Hi! Ask me about prices, booking, where we shoot or what we shoot. Tap a topic below or type your question.";
  var FALLBACK = "I am not sure about that one. The quickest way to get a proper answer is to message us on WhatsApp.";

  var toggle = document.getElementById("chatToggle");
  var panel = document.getElementById("chatPanel");
  var closeBtn = document.getElementById("chatClose");
  var log = document.getElementById("chatLog");
  var chips = document.getElementById("chatChips");
  var form = document.getElementById("chatForm");
  var input = document.getElementById("chatInput");
  if (!toggle || !panel) return;

  function add(who, text, extra) {
    var div = document.createElement("div");
    div.className = "chat-msg " + who;
    div.textContent = text;            // textContent keeps typed text from being run as HTML
    if (extra) {
      div.append(" ");
      var a = document.createElement("a");
      a.href = extra.href;
      a.textContent = extra.text;
      if (extra.href.indexOf("http") === 0) { a.target = "_blank"; a.rel = "noopener"; }
      else a.addEventListener("click", function () { panel.hidden = true; });
      div.append(a);
    }
    log.append(div);
    log.scrollTop = log.scrollHeight;
  }

  function find(text) {
    var q = " " + text.toLowerCase().replace(/[^a-z0-9 ]/g, " ") + " ";
    var best = null, bestScore = 0;
    TOPICS.forEach(function (topic) {
      var score = 0;
      topic.words.forEach(function (w) { if (q.indexOf(" " + w + " ") !== -1 || (w.indexOf(" ") !== -1 && q.indexOf(w) !== -1)) score++; });
      if (score > bestScore) { best = topic; bestScore = score; }
    });
    return best;
  }

  function reply(topic) {
    if (!topic) { add("bot", FALLBACK, { text: "Message us on WhatsApp", href: WHATSAPP }); return; }
    add("bot", topic.answer, topic.link || (topic.whatsapp ? { text: "Message us on WhatsApp", href: WHATSAPP } : null));
  }

  TOPICS.forEach(function (topic) {
    var b = document.createElement("button");
    b.type = "button"; b.className = "chat-chip"; b.textContent = topic.chip;
    b.addEventListener("click", function () { add("me", topic.chip); reply(topic); });
    chips.append(b);
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    add("me", text);
    input.value = "";
    if (/^(hi|hello|hey|salam|assalam|aoa|asalam)/i.test(text) && text.split(" ").length < 4) {
      add("bot", GREETING); return;
    }
    reply(find(text));
  });

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      if (!log.children.length) add("bot", GREETING);
      input.focus();
    } else toggle.focus();
  }
  toggle.addEventListener("click", function () { setOpen(panel.hidden); });
  closeBtn.addEventListener("click", function () { setOpen(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !panel.hidden) setOpen(false); });
})();