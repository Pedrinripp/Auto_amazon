

document.addEventListener("DOMContentLoaded", () => {

    const ALL_LINES = Array.isArray(window.__LINHAS) ? window.__LINHAS.slice() : [];
    const LINES_COUNTS = Array.isArray(window.__LINHAS_COUNTS) ? window.__LINHAS_COUNTS : [];
    const PREDEFINED = window.__PREDEFINED || {};

    const countsMap = {};
    LINES_COUNTS.forEach(it => countsMap[it.linha] = it.count || 0);

    const normalizedMap = {};
    ALL_LINES.forEach(name => {
        if (typeof name !== "string") return;
        normalizedMap[name.trim().toLowerCase()] = name;
    });

    function matchToActual(name) {
        if (!name && name !== "") return null;
        const key = String(name).trim().toLowerCase();
        return normalizedMap[key] || null;
    }

    const groupsSelected = new Map(); 
    let availableSet = new Set(ALL_LINES); 

    const gruposContainer = document.getElementById("grupos-container");
    const btnAdd = document.getElementById("btn-add");
    const selectPre = document.getElementById("predefined-select");
    const applyPre = document.getElementById("apply-predefined");
    const clearGroupBtn = document.getElementById("clear-group");
    const linhasList = document.getElementById("linhas-list");
    const totalGeralEl = document.getElementById("total-geral");

    function recomputeAvailable() {
        const used = new Set();
        for (const s of groupsSelected.values()) {
            for (const v of s) used.add(v);
        }
        availableSet = new Set(ALL_LINES.filter(x => !used.has(x)));
    }

    // criação de checkbox
    function createCheckbox(line, groupIndex, checked = false) {
        const label = document.createElement("label");
        label.className = "linha-label";

        const chk = document.createElement("input");
        chk.type = "checkbox";
        chk.name = `grupo_${groupIndex}`;
        chk.value = line;
        chk.checked = checked;

        chk.addEventListener("change", () => {
            const set = groupsSelected.get(groupIndex) || new Set();
            if (chk.checked) {
                // remove de outros grupos
                for (const [idx, s] of groupsSelected.entries()) {
                    if (idx !== groupIndex && s.has(line)) s.delete(line);
                }
                set.add(line);
                groupsSelected.set(groupIndex, set);
            } else {
                set.delete(line);
                groupsSelected.set(groupIndex, set);
            }
            recomputeAvailable();
            renderAllGroups();
            renderAvailablePanel();
        });

        const span = document.createElement("span");
        const c = countsMap[line] || 0;
        span.textContent = `${line} (${c})`;

        label.appendChild(chk);
        label.appendChild(span);
        return label;
    }

    // renderiza painel lateral (linhas disponíveis)
    function renderAvailablePanel() {
        if (!linhasList) return;
        linhasList.innerHTML = "";
        const arr = Array.from(availableSet);
        arr.sort((a,b) => (countsMap[b] || 0) - (countsMap[a] || 0) || a.localeCompare(b));
        let total = 0;
        arr.forEach(l => {
            const li = document.createElement("li");
            li.setAttribute("data-linha", l);
            const cnt = countsMap[l] || 0;
            li.textContent = `${l} (${cnt})`;
            linhasList.appendChild(li);
            total += cnt;
        });
        if (totalGeralEl) totalGeralEl.textContent = total;
    }

    // renderiza checboxes para um grupo específico
    function renderLinhasParaGrupo(gidx) {
        const box = document.querySelector(`.linhas-box[data-group="${gidx}"]`);
        if (!box) return;
        box.innerHTML = "";

        if (!groupsSelected.has(gidx)) groupsSelected.set(gidx, new Set());

        // seleciona items (no grupo) e disponíveis
        const selectedArr = Array.from(groupsSelected.get(gidx));
        const availableArr = Array.from(availableSet).filter(x => !selectedArr.includes(x));

        selectedArr.sort((a,b) => a.localeCompare(b));
        availableArr.sort((a,b) => (countsMap[b]||0) - (countsMap[a]||0) || a.localeCompare(b));

   
        selectedArr.forEach(l => box.appendChild(createCheckbox(l, gidx, true)));

        availableArr.forEach(l => box.appendChild(createCheckbox(l, gidx, false)));
    }

    function renderAllGroups() {
        const groupEls = Array.from(document.querySelectorAll(".grupo"));
        groupEls.forEach(el => {
            const idx = Number(el.getAttribute("data-index"));
            renderLinhasParaGrupo(idx);
        });
    }

    // adicionar grupo
    function adicionarGrupo() {
        const currentIndex = document.querySelectorAll('.grupo').length + 1;
        const div = document.createElement('div');
        div.className = 'grupo';
        div.setAttribute('data-index', currentIndex);
        if (!groupsSelected.has(currentIndex)) groupsSelected.set(currentIndex, new Set());
        div.innerHTML = `
            <h3>Grupo ${currentIndex}</h3>
            Nome do grupo:<br>
            <input type="text" name="grupo_nome_${currentIndex}" placeholder="Ex: Grupo ${currentIndex}" required>
            <div class="linhas-box" data-group="${currentIndex}"></div>
        `;
        gruposContainer.appendChild(div);
        renderLinhasParaGrupo(currentIndex);
    }

    // aplicar pré-definido — agora apenas com itens EXISTENTES no arquivo
    function aplicarPreDefinido(nomeGrupo) {
        if (!PREDEFINED[nomeGrupo]) return;
        const gruposEls = document.querySelectorAll('.grupo');
        if (!gruposEls.length) return;
        const ultimo = gruposEls[gruposEls.length - 1];
        const gidx = Number(ultimo.getAttribute('data-index'));
        if (!groupsSelected.has(gidx)) groupsSelected.set(gidx, new Set());

        // traduz itens do PREDEFINED para os nomes reais que EXISTEM no dataset 
        const itensRaw = PREDEFINED[nomeGrupo].map(x => String(x));
        const itensValidos = [];
        itensRaw.forEach(item => {
            const actual = matchToActual(item); // retorna null se não existir
            if (actual) itensValidos.push(actual);
        });

        // adiciona somente itens válidos e não usados
        for (const item of itensValidos) {
            let usedElsewhere = false;
            for (const [idx, s] of groupsSelected.entries()) {
                if (idx !== gidx && s.has(item)) { usedElsewhere = true; break; }
            }
            if (!usedElsewhere) groupsSelected.get(gidx).add(item);
        }

        recomputeAvailable();
        renderAllGroups();
        renderAvailablePanel();
    }

    // limpar grupo atual (remover seleções)
    function clearGroupCurrent() {
        const gruposEls = document.querySelectorAll('.grupo');
        if (!gruposEls.length) return;
        const ultimo = gruposEls[gruposEls.length - 1];
        const gidx = Number(ultimo.getAttribute('data-index'));
        groupsSelected.set(gidx, new Set());
        recomputeAvailable();
        renderAllGroups();
        renderAvailablePanel();
    }

    // inicialização
    if (!groupsSelected.has(1)) groupsSelected.set(1, new Set());
    recomputeAvailable();
    renderAllGroups();
    renderAvailablePanel();

    // eventos
    btnAdd.addEventListener('click', adicionarGrupo);

    applyPre.addEventListener('click', () => {
        const nome = selectPre.value;
        if (!nome) return alert("Escolha um grupo pré-definido antes.");
        aplicarPreDefinido(nome);
    });

    clearGroupBtn.addEventListener('click', () => {
        if (!confirm("Deseja remover TODAS as seleções do grupo atual?")) return;
        clearGroupCurrent();
    });

    // expõe estado para debug
    window._groupsSelected = groupsSelected;
    window._availableSet = availableSet;
    window._matchToActual = matchToActual;
});
