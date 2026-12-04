(function() {
  function mount(container, bridge) {
    container.innerHTML = [
      '<div class="glass" style="display:flex;flex-direction:column;gap:12px;">',
      '  <div style="display:flex;justify-content:space-between;align-items:center;">',
      '    <div>',
      '      <div style="font-size:15px;font-weight:700;">Memory Vault & Key</div>',
      '      <div style="font-size:12px;color:#94a3b8;">Firebase memories manage karein ya apni AQ/API key yahan se test/update karein.</div>',
      '    </div>',
      '    <span id="vaultTotalBadge" style="font-size:11px;padding:3px 8px;border-radius:999px;background:rgba(99,102,241,0.2);color:#c7d2fe;">0 Items</span>',
      '  </div>',
      '  <div style="display:flex;gap:8px;">',
      '    <input id="keyOverrideInput" type="text" placeholder="Nayi key paste karein (optional)..." style="flex:1;padding:9px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.16);background:#0f172a;color:#fff;font-size:13px;" />',
      '    <button id="keyApplyBtn" type="button" style="padding:9px 14px;border-radius:10px;border:none;background:#4f46e5;color:#fff;font-size:13px;font-weight:600;">Apply Key</button>',
      '  </div>',
      '  <div style="display:flex;gap:8px;">',
      '    <input id="vaultAddInput" type="text" placeholder="Nayi memory ya rule likho..." style="flex:1;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,0.16);background:#0f172a;color:#fff;font-size:14px;" />',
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
      '  <div id="vaultListBox" style="display:flex;flex-direction:column;gap:8px;max-height:340px;overflow-y:auto;padding-right:4px;"></div>',
      '</div>'
    ].join("");

    var listBox = document.getElementById("vaultListBox");
    var input = document.getElementById("vaultAddInput");
    var select = document.getElementById("vaultCatSelect");
    var addBtn = document.getElementById("vaultAddBtn");
    var totalBadge = document.getElementById("vaultTotalBadge");
    var keyInp = document.getElementById("keyOverrideInput");
    var keyBtn = document.getElementById("keyApplyBtn");

    keyBtn.addEventListener("click", function() {
      var k = (keyInp.value || "").trim();
      if (!k) return;
      bridge.setKey(k);
      keyInp.value = "";
      bridge.setStatus("Key Updated");
    });

    function renderList() {
      var all = bridge.getAllMemories();
      totalBadge.textContent = all.length + " Items";
      listBox.innerHTML = "";
      if (!all.length) {
        listBox.innerHTML = '<div style="font-size:12px;color:#64748b;padding:10px;">Abhi koi memory save nahi hai.</div>';
        return;
      }
      for (var i = 0; i < all.length; i++) {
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
            await bridge.deleteMemory(item.id);
          });

          row.appendChild(left);
          row.appendChild(del);
          listBox.appendChild(row);
        })(all[i]);
      }
    }

    addBtn.addEventListener("click", async function() {
      var val = (input.value || "").trim();
      if (!val) return;
      addBtn.disabled = true;
      await bridge.saveMemory(val, select.value);
      input.value = "";
      addBtn.disabled = false;
    });

    bridge.on("memories:updated", renderList);
    renderList();
  }

  window.NovaBridge.registerFeature("memory-vault", { mount: mount });
})();
