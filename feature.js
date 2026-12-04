(function() {
  var history = [];
  var sending = false;

  function waitMs(ms) {
    return new Promise(function(resolve) { setTimeout(resolve, ms); });
  }

  // Filter out casual small talk so garbage doesn't enter memory
  function isTrivialGreeting(text) {
    var cleaned = text.trim().toLowerCase().replace(/[^a-zA-Z0-9\u0900-\u097F\s]/g, "");
    var casual = [
      "hi", "hello", "hey", "yo", "kya haal", "kaise ho", "kya haal hai",
      "namaste", "bye", "ok", "okay", "theek hai", "hlo", "helo", "good morning",
      "good night", "kya chal raha", "ha", "haan", "nahi", "no", "yes", "suno", "bol"
    ];
    return casual.indexOf(cleaned) !== -1 || cleaned.length < 3;
  }

  // Secondary LLM call to extract meaningful long-term facts
  async function backgroundMemoryLearner(bridge, userText, modelReply) {
    if (isTrivialGreeting(userText)) return;

    var endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(bridge.config.model) +
      ":generateContent?key=" + encodeURIComponent(bridge.config.geminiApiKey);

    var prompt = "Task: Analyze the user message and extract ONLY permanent personal facts or instructions.\n" +
      "Ignore casual chit-chat, greetings, questions, or temporary banter.\n" +
      "If a permanent fact exists (like name, device, preferences, goals, rules), return ONLY the fact in one short sentence.\n" +
      "If NO permanent fact exists, respond with exactly: NONE\n\n" +
      "User Message: \"" + userText + "\"\n" +
      "Assistant Reply: \"" + modelReply.slice(0, 150) + "\"";

    try {
      var res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 60 }
        })
      });
      if (!res.ok) return;
      var data = await res.json();
      var extracted = (((data || {}).candidates || [])[0] || {}).content;
      var fact = (extracted && extracted.parts && extracted.parts[0]) ? extracted.parts[0].text.trim() : "";
      
      if (fact && fact !== "NONE" && !/^none[.!]*$/i.test(fact) && fact.length > 3) {
        await bridge.saveMemory(fact);
      }
    } catch (err) {
      console.warn("Background memory extractor skipped:", err.message);
    }
  }

  async function streamReply(bridge, payload, bubble, metaEl) {
    var endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" +
      encodeURIComponent(bridge.config.model) +
      ":streamGenerateContent?alt=sse&key=" + encodeURIComponent(bridge.config.geminiApiKey);

    for (var attempt = 0; attempt <= 2; attempt++) {
      metaEl.textContent = "Server se connect ho raha hai...";
      bridge.setStatus("Connecting");

      var res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        var errJson = {};
        try { errJson = await res.json(); } catch (e) {}
        var errMsg = (errJson && errJson.error && errJson.error.message) ? errJson.error.message : ("HTTP " + res.status);
        var busy = res.status === 429 || res.status === 503 || /high demand|overloaded|unavailable/i.test(errMsg);
        if (busy && attempt < 2) {
          metaEl.textContent = "Server busy hai, retry (" + (attempt + 1) + "/2)...";
          bridge.setStatus("Retrying");
          await waitMs(1000 * (attempt + 1));
          continue;
        }
        throw new Error(errMsg);
      }

      if (!res.body || !res.body.getReader) {
        var data = await res.json();
        var parts = (((data || {}).candidates || [])[0] || {}).content;
        var list = (parts && parts.parts) ? parts.parts : [];
        var txt = "";
        for (var j = 0; j < list.length; j++) {
          if (list[j] && list[j].text) txt += list[j].text;
        }
        metaEl.textContent = "Complete";
        bridge.setStatus("Ready");
        return txt || "Koi jawab nahi mila.";
      }

      metaEl.textContent = "Live streaming...";
      bridge.setStatus("Streaming");

      var reader = res.body.getReader();
      var decoder = new TextDecoder();
      var buf = "";
      var out = "";
      var textNode = document.createTextNode("");
      bubble.appendChild(textNode);

      while (true) {
        var step = await reader.read();
        if (step.done) break;
        buf += decoder.decode(step.value, { stream: true });
        var lines = buf.split("\n");
        buf = lines.pop() || "";

        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (line.indexOf("data:") !== 0) continue;
          var jsonPart = line.slice(5).trim();
          if (!jsonPart || jsonPart === "[DONE]") continue;
          try {
            var obj = JSON.parse(jsonPart);
            var c = (((obj || {}).candidates || [])[0] || {}).content;
            var p = (c && c.parts) ? c.parts : [];
            for (var k = 0; k < p.length; k++) {
              if (p[k] && p[k].text) {
                out += p[k].text;
                textNode.nodeValue = out;
                var box = document.getElementById("bridgeChatBox");
                if (box) box.scrollTop = box.scrollHeight;
              }
            }
          } catch (e) {}
        }
      }

      metaEl.textContent = "Complete";
      bridge.setStatus("Connected");
      return out || "Koi jawab nahi mila.";
    }
  }

  function mount(container, bridge) {
    container.innerHTML = [
      '<div class="glass" style="display:flex;flex-direction:column;gap:10px;flex:1;">',
      '  <div id="memoryPillBox" style="font-size:11px;color:#94a3b8;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">',
      '    <span>Firebase RAG:</span><span id="activeMemCount" style="color:#818cf8;font-weight:600;">0 memories relevant</span>',
      '  </div>',
      '  <div id="bridgeChatBox" style="height:350px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding-right:4px;">',
      '    <div style="align-self:flex-start;max-width:85%;padding:10px 13px;border-radius:14px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.12);font-size:14px;line-height:1.45;">Nova Brain ready hai! Faltu greetings ignore hongi aur kaam ki baatein Firebase memory mein smartly store hongi.</div>',
      '  </div>',
      '  <div style="display:flex;gap:8px;">',
      '    <input id="bridgeChatInput" type="text" placeholder="Kuch bhi bolo ya poochho..." autocomplete="off" style="flex:1;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,0.16);background:#0f172a;color:#fff;font-size:15px;" />',
      '    <button id="bridgeSendBtn" type="button" style="padding:12px 18px;border-radius:12px;border:none;background:#6366f1;color:#fff;font-size:15px;font-weight:600;">Bhejo</button>',
      '  </div>',
      '</div>'
    ].join("");

    var chatBox = document.getElementById("bridgeChatBox");
    var input = document.getElementById("bridgeChatInput");
    var sendBtn = document.getElementById("bridgeSendBtn");
    var activeMemCount = document.getElementById("activeMemCount");

    function pushBubble(text, who) {
      var d = document.createElement("div");
      d.style.maxWidth = "85%";
      d.style.padding = "10px 13px";
      d.style.borderRadius = "14px";
      d.style.fontSize = "14px";
      d.style.lineHeight = "1.45";
      d.style.whiteSpace = "pre-wrap";
      d.style.wordBreak = "break-word";
      if (who === "user") {
        d.style.alignSelf = "flex-end";
        d.style.background = "linear-gradient(135deg,#4f46e5,#7c3aed)";
        d.style.color = "#fff";
      } else {
        d.style.alignSelf = "flex-start";
        d.style.background = "rgba(255,255,255,0.08)";
        d.style.border = "1px solid rgba(255,255,255,0.12)";
      }
      d.textContent = text;
      chatBox.appendChild(d);
      chatBox.scrollTop = chatBox.scrollHeight;
      return d;
    }

    async function sendNow() {
      if (sending) return;
      var q = (input.value || "").trim();
      if (!q) return;

      sending = true;
      sendBtn.disabled = true;
      input.value = "";

      pushBubble(q, "user");

      // Smart RAG: Only retrieve relevant memories to save tokens!
      var relevantMemories = bridge.getRelevantMemories(q);
      if (activeMemCount) {
        activeMemCount.textContent = relevantMemories.length + " relevant items injected (tokens saved!)";
      }

      var aiWrap = pushBubble("", "ai");
      var meta = document.createElement("div");
      meta.style.fontSize = "11px";
      meta.style.color = "#93c5fd";
      meta.style.marginBottom = "4px";
      meta.textContent = "Soch raha hoon...";
      aiWrap.appendChild(meta);

      var sys = "You are Nova, an authentic, adaptive, sharp AI Brain like Gemini.\n" +
        "Reply naturally, concisely, and directly in Hinglish, Hindi, or English.\n" +
        "Do not sound robotic. Never dump unnecessary context.";

      if (relevantMemories.length > 0) {
        sys += "\n\n[RELEVANT RETRIEVED MEMORIES FROM CLOUD FIREBASE]:\n" +
          relevantMemories.map(function(m) { return "• [" + m.category + "] " + m.fact; }).join("\n");
      }

      var recent = history.concat([{ role: "user", parts: [{ text: q }] }]).slice(-8);
      var payload = {
        systemInstruction: { parts: [{ text: sys }] },
        contents: recent,
        generationConfig: { temperature: 0.7, maxOutputTokens: 500 }
      };

      try {
        var reply = await streamReply(bridge, payload, aiWrap, meta);
        history.push({ role: "user", parts: [{ text: q }] });
        history.push({ role: "model", parts: [{ text: reply }] });
        if (history.length > 8) history = history.slice(-8);

        // Run background extractor for long-term memory (async, non-blocking)
        backgroundMemoryLearner(bridge, q, reply);

      } catch (err) {
        meta.textContent = "Error";
        bridge.setStatus("Error");
        aiWrap.appendChild(document.createTextNode("Error: " + err.message));
      } finally {
        sending = false;
        sendBtn.disabled = false;
        chatBox.scrollTop = chatBox.scrollHeight;
      }
    }

    sendBtn.addEventListener("click", sendNow);
    input.addEventListener("keydown", function(e) {
      if (e.key === "Enter" || e.keyCode === 13) {
        e.preventDefault();
        sendNow();
      }
    });
  }

  window.NovaBridge.registerFeature("brain-chat", { mount: mount });
})();
