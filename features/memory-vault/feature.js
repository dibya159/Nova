(function() {
  function mount(container, bridge) {
    container.innerHTML = [
      '<div class="glass" style="display:flex;flex-direction:column;gap:12px;">',
      '  <div style="display:flex;justify-content:space-between;align-items:center;">',
      '    <div>',
      '      <div style="font-size:15px;font-weight:700;">Firebase Memory Vault</div>',
      '      <div style="font-size:12px;color:#94a3b8;">Organized by categories (RAG indexed). Sirf context ke hisaab se API ko bheja jata hai.</div>',
      '    </div>',
      '    <span id="vaultTotalBadge" style="font-size:11px;padding:3px 8px;border-radius:999px;background:rgba(99,102,241,0.2);color:#c7d2fe;">0 Items</span>',
      '  </div>',
      '  <div style="display:flex;gap:6px;flex-wrap:wrap;" id="categoryFilterRow">',
      '    <button class="cat-pill active" data-cat="all" style="font-size:12px;padding:5px 10px;border-radius:10px;background:#6366f1;color:#fff;border:none;">All</button>',
      '    <button class="cat-pill" data-cat="identity" style="font-size:12px;padding:5px 10px;border-radius:10px;background:rgba(255,255,255,0.06);color:#94a3b8;border:1px solid rgba(255,255,255,0.1);">Identity</button>',
      '    <button class="cat-pill" data-cat="preferences" style="font-size:12px;padding:5px 10px;border-radius:10px;background:rgba(255,255,255,0.06);color:#94a3b8;border:1px solid rgba(255,255,255,0.1);">Preferences</button>',
      '    <button class="cat-pill" data-cat="projects" style="font-size:12px;padding:5px 10px;border-radius:10px;background:rgba(255,255,255,0.06);color:#94a3b8;border:1px solid rgba(255,255,255,0.1);">Projects</button>',
      '    <button class="cat-pill" data-cat="device" style="font-size:12px;padding:5px 10px;border-radius:10px;background:rgba(255,255,255,0.06);color:#94a3b8;border:1px solid rgba(255,255,255,0.1);">Device</button>',
      '    <button class="cat-pill" data-cat="rules" style="font-size:12px;padding:5px 10px;border-radius:10px;background:rgba(255,255,255,0.06);color:#94a3b8;border:1px solid rgba(255,255,255,0.1);">Rules</button>',
      '  </div>',
      '  <div style="display:flex;gap:8px;">',
      '    <input id="vaultAddInput" type="text" placeholder="Direct koi naya rule ya fact save karein..." style="flex:1;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,0.16);background:#0f172a;color:#fff;font-size:14px;" />',
      '    <select id="vaultCatSelect" style="padding:10px;border-radius:12px;border:1px solid rgba(255,255,255,0.16);background:#0f172a;color:#fff;font-size:13px;">',
      '      <option value="identity">Identity</option>',
      '      <option value="preferences">Preferences</option>',
      '      <option value="projects">Projects</option>',
      '      <option value="device">Device</option>',
      '      <option value="rules">Rules</option>',
      '      <option value="general">General</option>',
      '    </select>',
      '    <button id="vaultAddBtn" type="button" style="padding:10px 16px;border-radius:12px;border:none;background:#6366f1;color:#fff;font-weight:600;">Add</button>',
      '  </div>',
      '  <div id="vaultListBox" style="display:flex;flex-direction:column;gap:8px;max-height:380px;overflow-y:auto;padding-right:4px;"></div>',
      '</div>'
    ].join("");

    var currentCat = "all";
    var listBox = document.getElementById("vaultListBox");
    var input = document.getElementById("vaultAddInput");
    var select = document.getElementById("vaultCatSelect");
    var addBtn = document.getElementById("vaultAddBtn");
    var totalBadge = document.getElementById("vaultTotalBadge");
    var filterPills = document.querySelectorAll(".cat-pill");

    function renderList() {
      var all = bridge.getAllMemories();
      totalBadge.textContent = all.length + " Items";

      var filtered = (currentCat === "all") ? all : all.filter(function(m) { return m.category === currentCat; });
      listBox.innerHTML = "";

      if (!filtered.length) {
        listBox.innerHTML = '<div style="font-size:12px;color:#64748b;padding:10px;">Is category mein koi memory nahi hai.</div>';
        return;
      }

      for (var i = 0; i < filtered.length; i++) {
        (function(item) {
          var row = document.createElement("div");
          row.style.display = "flex";
          row.style.justifyContent = "space-between";
          row.style.alignItems = "center";
          row.style.gap = "8px";
          row.style.padding = "9px 12px";
          row.style.borderRadius = "12px";
          row.style.background = "rgba(15,23,42,0.75)";
          row.style.border = "1px solid rgba(255,255,255,0.1)";

          var left = document.createElement("div");
          left.style.display = "flex";
          left.style.flexDirection = "column";
          left.style.gap = "3px";

          var catBadge = document.createElement("span");
          catBadge.style.fontSize = "10px";
          catBadge.style.textTransform = "uppercase";
          catBadge.style.letterSpacing = "0.5px";
          catBadge.style.color = "#818cf8";
          catBadge.textContent = item.category || "general";

          var factText = document.createElement("span");
          factText.style.fontSize = "13px";
          factText.textContent = item.fact;

          left.appendChild(catBadge);
          left.appendChild(factText);

          var del = document.createElement("button");
          del.type = "button";
          del.textContent = "Delete";
          del.style.padding = "5px 10px";
          del.style.borderRadius = "8px";
          del.style.border = "none";
          del.style.background = "rgba(239,68,68,0.22)";
          del.style.color = "#fca5a5";
          del.style.fontSize = "12px";
          del.addEventListener("click", async function() {
            del.disabled = true;
            del.textContent = "...";
            await bridge.deleteMemory(item.id);
          });

          row.appendChild(left);
          row.appendChild(del);
          listBox.appendChild(row);
        })(filtered[i]);
      }
    }

    filterPills.forEach(function(pill) {
      pill.addEventListener("click", function() {
        filterPills.forEach(function(p) {
          p.style.background = "rgba(255,255,255,0.06)";
          p.style.color = "#94a3b8";
          p.style.border = "1px solid rgba(255,255,255,0.1)";
        });
        pill.style.background = "#6366f1";
        pill.style.color = "#fff";
        pill.style.border = "none";
        currentCat = pill.getAttribute("data-cat");
        renderList();
      });
    });

    addBtn.addEventListener("click", async function() {
      var val = (input.value || "").trim();
      if (!val) return;
      var cat = select.value;
      addBtn.disabled = true;
      addBtn.textContent = "...";
      await bridge.saveMemory(val, cat);
      input.value = "";
      addBtn.disabled = false;
      addBtn.textContent = "Add";
    });

    bridge.on("memories:updated", function() {
      renderList();
    });

    renderList();
  }

  window.NovaBridge.registerFeature("memory-vault", { mount: mount });
})();
