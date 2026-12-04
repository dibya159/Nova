(function() {
  var FIREBASE_CONFIG = {
    apiKey: "AIzaSyB8kRVhA9ELK_0p01GGkEwKNFoMiSIfP70",
    authDomain: "nova-e4714.firebaseapp.com",
    projectId: "nova-e4714",
    storageBucket: "nova-e4714.firebasestorage.app",
    messagingSenderId: "460539155416",
    appId: "1:460539155416:web:ab7b2e215110f845d298ad",
    measurementId: "G-3EL2H3M37R"
  };

  var CONFIG = {
    featuresUrl: "./features.json",
    geminiApiKey: "AQ.Ab8RN6KVgqQNw5RNRNNSIjhdFXHgftj1sDB7RyqFElxfrE5c-w",
    model: "gemini-3.5-flash-lite",
    activeTabKey: "nova_brain_active_tab_v1"
  };

  var db = null;
  var memoriesCache = [];
  var loadedModules = {};
  var currentFeatureId = null;

  function setStatus(text) {
    var el = document.getElementById("bridgeStatus");
    if (el) el.textContent = text;
  }

  function setMeta(text) {
    var el = document.getElementById("bridgeMeta");
    if (el) el.textContent = text;
  }

  // Initialize Firebase Firestore
  try {
    if (!firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    db = firebase.firestore();
  } catch (err) {
    console.error("Firebase init failed:", err);
  }

  // Event system
  var listeners = {};
  function on(name, fn) {
    if (!listeners[name]) listeners[name] = [];
    listeners[name].push(fn);
  }
  function emit(name, data) {
    var list = listeners[name] || [];
    for (var i = 0; i < list.length; i++) {
      try { list[i](data); } catch (e) {}
    }
  }

  // Real-time synchronization of memories from Firestore
  function listenMemories() {
    if (!db) return;
    db.collection("brain_memories")
      .orderBy("timestamp", "desc")
      .onSnapshot(function(snapshot) {
        var list = [];
        snapshot.forEach(function(doc) {
          var d = doc.data();
          d.id = doc.id;
          list.push(d);
        });
        memoriesCache = list;
        emit("memories:updated", memoriesCache);
      }, function(error) {
        console.warn("Firestore onSnapshot error:", error.message);
        setStatus("DB Offline");
      });
  }

  // Smart Classifier: categorize & extract keywords
  function classifyFact(text) {
    var lower = text.toLowerCase();
    var category = "general";
    if (/(naam|name|call me|hu mai|boss|dibya|who am i)/i.test(lower)) {
      category = "identity";
    } else if (/(pasand|like|love|dislike|fav|hate|hobbi|colour|color|khana)/i.test(lower)) {
      category = "preferences";
    } else if (/(project|code|repo|github|game|app|build|fight|website|firebase|bridge)/i.test(lower)) {
      category = "projects";
    } else if (/(phone|device|realme|ram|storage|laptop|pc|spec)/i.test(lower)) {
      category = "device";
    } else if (/(rule|hamesha|never|kabhi nahi|aise hi|prompt|strict)/i.test(lower)) {
      category = "rules";
    }

    var words = lower.replace(/[^a-zA-Z0-9\u0900-\u097F\u0980-\u09FF\s]/g, "").split(/\s+/);
    var stopWords = ["mai","mera","meri","mere","hai","hu","ko","se","ka","ki","ke","aur","bhi","is","the","to","a","in","and","of"];
    var keywords = words.filter(function(w) { return w.length > 2 && stopWords.indexOf(w) === -1; });

    return {
      category: category,
      keywords: Array.from(new Set(keywords))
    };
  }

  // Add memory to Firestore
  async function saveMemory(factText, manualCategory) {
    var clean = String(factText || "").trim();
    if (!clean) return;

    var meta = classifyFact(clean);
    var item = {
      fact: clean,
      category: manualCategory || meta.category,
      keywords: meta.keywords,
      timestamp: firebase.firestore.FieldValue.serverTimestamp()
    };

    if (db) {
      await db.collection("brain_memories").add(item);
    } else {
      item.id = "local_" + Date.now();
      memoriesCache.unshift(item);
      emit("memories:updated", memoriesCache);
    }
  }

  // Delete memory
  async function deleteMemory(id) {
    if (db && id && !id.startsWith("local_")) {
      await db.collection("brain_memories").doc(id).delete();
    } else {
      memoriesCache = memoriesCache.filter(function(m) { return m.id !== id; });
      emit("memories:updated", memoriesCache);
    }
  }

  // Filter memories strictly relevant to user's question (Smart RAG - save tokens!)
  function getRelevantMemories(query) {
    var q = query.toLowerCase();

    // If query asks for complete memory / summary
    if (/(kya yaad hai|sab batao|sari memory|meri yadein|what do you know|all memories)/i.test(q)) {
      return memoriesCache.slice(0, 15);
    }

    var detected = classifyFact(q);
    var scored = memoriesCache.map(function(item) {
      var score = 0;
      // Category match
      if (item.category === detected.category && item.category !== "general") {
        score += 4;
      }
      // Keyword overlap
      if (item.keywords && Array.isArray(item.keywords)) {
        for (var i = 0; i < detected.keywords.length; i++) {
          if (item.keywords.indexOf(detected.keywords[i]) !== -1) {
            score += 3;
          }
        }
      }
      // Direct text inclusion
      if (q.indexOf(item.fact.toLowerCase()) !== -1 || item.fact.toLowerCase().indexOf(q) !== -1) {
        score += 5;
      }
      return { item: item, score: score };
    });

    var filtered = scored
      .filter(function(x) { return x.score > 0; })
      .sort(function(a, b) { return b.score - a.score; })
      .map(function(x) { return x.item; });

    // Always include identity and core rules if available (max 1 of each) to maintain persona
    var identityItem = memoriesCache.find(function(m) { return m.category === "identity"; });
    if (identityItem && filtered.indexOf(identityItem) === -1) {
      filtered.unshift(identityItem);
    }

    // Limit to max 4 most relevant items to save Google API tokens!
    return filtered.slice(0, 4);
  }

  // Script Loader
  function loadScript(src) {
    return new Promise(function(resolve, reject) {
      var existing = document.querySelector('script[data-bridge-src="' + src + '"]');
      if (existing) { resolve(); return; }
      var s = document.createElement("script");
      s.src = src;
      s.async = true;
      s.setAttribute("data-bridge-src", src);
      s.onload = function() { resolve(); };
      s.onerror = function() { reject(new Error("Module load failed: " + src)); };
      document.body.appendChild(s);
    });
  }

  async function activateFeature(feature) {
    var stage = document.getElementById("stage");
    if (!stage || !feature) return;

    currentFeatureId = feature.id;
    try { localStorage.setItem(CONFIG.activeTabKey, feature.id); } catch (e) {}

    var buttons = document.querySelectorAll(".tab-btn");
    for (var i = 0; i < buttons.length; i++) {
      if (buttons[i].getAttribute("data-feature-id") === feature.id) {
        buttons[i].classList.add("active");
      } else {
        buttons[i].classList.remove("active");
      }
    }

    setStatus("Loading " + feature.title);
    stage.innerHTML = '<div class="glass" style="color:#94a3b8;font-size:13px;">Loading ' + feature.title + '...</div>';

    try {
      await loadScript(feature.entry);
      var mod = loadedModules[feature.id];
      if (!mod || typeof mod.mount !== "function") {
        throw new Error("mount() missing in " + feature.id);
      }
      stage.innerHTML = "";
      await mod.mount(stage, window.NovaBridge);
      setStatus("Connected");
    } catch (err) {
      setStatus("Error");
      stage.innerHTML = '<div class="glass" style="color:#fca5a5;font-size:13px;">Error: ' + err.message + '</div>';
    }
  }

  function buildTabs(features) {
    var nav = document.getElementById("navTabs");
    if (!nav) return;
    nav.innerHTML = "";

    var savedId = null;
    try { savedId = localStorage.getItem(CONFIG.activeTabKey); } catch (e) {}
    var initial = features[0];

    for (var i = 0; i < features.length; i++) {
      var f = features[i];
      if (f.id === savedId) initial = f;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab-btn";
      btn.textContent = f.label || f.title;
      btn.setAttribute("data-feature-id", f.id);
      (function(feat) {
        btn.addEventListener("click", function() { activateFeature(feat); });
      })(f);
      nav.appendChild(btn);
    }
    if (initial) activateFeature(initial);
  }

  window.NovaBridge = {
    config: CONFIG,
    db: db,
    registerFeature: function(id, api) { loadedModules[id] = api; },
    getAllMemories: function() { return memoriesCache.slice(); },
    getRelevantMemories: getRelevantMemories,
    saveMemory: saveMemory,
    deleteMemory: deleteMemory,
    setStatus: setStatus,
    on: on,
    emit: emit
  };

  async function initBridge() {
    setStatus("Connecting DB");
    listenMemories();

    try {
      var res = await fetch(CONFIG.featuresUrl + "?t=" + Date.now());
      if (!res.ok) throw new Error("features.json load failed");
      var data = await res.json();
      var list = (data && Array.isArray(data.features)) ? data.features.filter(function(x) { return x.enabled !== false; }) : [];
      setMeta((data.appName || "Nova AI Brain") + " • Firebase Cloud Synced");
      buildTabs(list);
    } catch (err) {
      setStatus("Bridge Error");
      var stage = document.getElementById("stage");
      if (stage) {
        stage.innerHTML = '<div class="glass" style="font-size:13px;line-height:1.5;color:#fca5a5;">' + err.message + '<br><span style="color:#94a3b8;">GitHub Pages ya local web server par open karein.</span></div>';
      }
    }
  }

  initBridge();
})();
