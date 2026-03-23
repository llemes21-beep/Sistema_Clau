// Configuration Constants
const START_HOUR = 6;
const END_HOUR = 24; // 24 = midnight of next day visually
const PIXELS_PER_HOUR = 80;
const PIXELS_PER_MINUTE = PIXELS_PER_HOUR / 60;

// State
let appSettings = {
    userName: '',
    bgColor: 'bg-polen',
    theme: 'theme-minimalista',
    font: 'font-inter',
    rewardType: 'palmas',
    rewardMode: 'ambos',
    fixedTasks: [
        { id: 'fx1', name: 'Beber Água💧', auto: true },
        { id: 'fx2', name: 'Meditação🧘', auto: true },
        { id: 'fx3', name: 'Remédios💊', auto: true }
    ],
    assistantPet: '🐮', // default pet
    lastOpenedDate: '', // to handle auto-insertion
    googleSyncUrl: '' // URL do Google Apps Script para sincronia
};

let currentViewDate = '';

function getTodayStr() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().split('T')[0];
}

let agendaTasks = []; 
// Task structure: { id, text, top, height, colorClass, isDone }

// DOM Elements
const timeLabelsContainer = document.getElementById('time-labels');
const timeGrid = document.getElementById('time-grid');
const dragBox = document.getElementById('drag-selection-box');
const fixedBank = document.getElementById('draggable-bank-items');
const modal = document.getElementById('onboarding-modal');

// Init
function init() {
    loadSettings();
    applySettingsToDOM();
    generateTimeGrid();
    checkAutoTasksAndLoadAgenda();
    renderFixedBank();
    setupEvents();
    renderCurrentDate();
    setupFutureTaskEvents();
    setupAssistantEvents();
    trackActiveDaysAndAchievements();
    setupDateNavEvents();
    
    // Show modal if it's the very first time
    if (!localStorage.getItem('adhd_agenda_init')) {
        modal.classList.remove('hidden');
        localStorage.setItem('adhd_agenda_init', 'true');
    }

    // Sincronia inicial se houver URL
    if(appSettings.googleSyncUrl) {
        syncCloud('pull');
    }
}

function renderCurrentDate() {
    const dateEl = document.getElementById('current-date-display');
    if(!dateEl) return;
    
    if(!currentViewDate) currentViewDate = getTodayStr();
    const parts = currentViewDate.split('-');
    const viewDateObj = new Date(parts[0], parts[1] - 1, parts[2]);
    
    const options = { weekday: 'long', day: 'numeric', month: 'long' };
    let dateStr = viewDateObj.toLocaleDateString('pt-BR', options);
    dateStr = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
    
    const todayStr = getTodayStr();
    if(currentViewDate === todayStr) {
        dateStr = `Hoje: ` + dateStr;
    }
    
    dateEl.textContent = dateStr;
}

function loadSettings() {
    const saved = localStorage.getItem('adhd_settings');
    if (saved) {
        appSettings = { ...appSettings, ...JSON.parse(saved) };
    }
}

function saveSettings() {
    localStorage.setItem('adhd_settings', JSON.stringify(appSettings));
}

function applySettingsToDOM() {
    // Body classes
    document.body.className = `${appSettings.theme} ${appSettings.font} ${appSettings.bgColor}`;
    
    const nameInput = document.getElementById('user-name-input');
    if(nameInput) nameInput.value = appSettings.userName || '';
    
    const gcalInput = document.getElementById('gcal-email');
    if(gcalInput) gcalInput.value = appSettings.gcalEmail || '';
    
    const gcalBtn = document.getElementById('open-gcal-btn');
    if(gcalBtn) {
        if(appSettings.gcalEmail && appSettings.gcalEmail.trim().length > 3) {
            gcalBtn.classList.remove('hidden');
        } else {
            gcalBtn.classList.add('hidden');
        }
    }

    const syncInput = document.getElementById('sync-url-input');
    if(syncInput) syncInput.value = appSettings.googleSyncUrl || '';
    
    // Atualizar visual do botão de status de sincronia
    const syncStatusBtn = document.getElementById('cloud-sync-status-btn');
    if(syncStatusBtn) {
        if(appSettings.googleSyncUrl) {
            syncStatusBtn.style.opacity = "1";
            syncStatusBtn.style.color = "var(--accent-color)";
            syncStatusBtn.innerHTML = '<i data-lucide="cloud"></i>';
        } else {
            syncStatusBtn.style.opacity = "0.5";
            syncStatusBtn.style.color = "var(--text-muted)";
            syncStatusBtn.innerHTML = '<i data-lucide="cloud-off"></i>';
        }
        lucide.createIcons();
    }
    document.querySelectorAll('.color-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.bg === appSettings.bgColor);
    });
    document.getElementById('theme-select').value = appSettings.theme;
    document.getElementById('font-select').value = appSettings.font;
    document.getElementById('reward-type-select').value = appSettings.rewardType;
    document.getElementById('reward-mode-select').value = appSettings.rewardMode;
    
    // Configurações do Assistente (Pet)
    const petSelect = document.getElementById('assistant-pet-select');
    if(petSelect) petSelect.value = appSettings.assistantPet || '🐮';
    
    const fabBtn = document.getElementById('assistant-fab');
    if(fabBtn) fabBtn.textContent = appSettings.assistantPet || '🐮';
    
    const modalIcon = document.getElementById('assistant-modal-icon');
    if(modalIcon) modalIcon.textContent = appSettings.assistantPet || '🐮';
    
    renderSettingsFixedTasks();
}

function generateTimeGrid() {
    timeLabelsContainer.innerHTML = '';
    
    // Set grid height explicitly
    const totalHours = END_HOUR - START_HOUR;
    timeGrid.style.minHeight = `${totalHours * PIXELS_PER_HOUR}px`;

    for (let i = START_HOUR; i < END_HOUR; i++) {
        const div = document.createElement('div');
        div.className = 'time-label';
        // Format as 06:00
        const hourStr = i.toString().padStart(2, '0') + ':00';
        div.textContent = hourStr;
        timeLabelsContainer.appendChild(div);
    }
}

// ------ Tasks Logic & Rendering ------

function checkAutoTasksAndLoadAgenda() {
    currentViewDate = getTodayStr();
    loadAgendaForDate(currentViewDate);
}

function loadAgendaForDate(dateStr) {
    const today = getTodayStr();
    let unifiedDays = JSON.parse(localStorage.getItem('adhd_unified_days') || '{}');
    
    // Fallback inicial
    if(!unifiedDays[today]) {
        let oldToday = JSON.parse(localStorage.getItem('adhd_agenda_tasks') || '[]');
        unifiedDays[today] = oldToday || [];
    }

    if (appSettings.lastOpenedDate !== today && dateStr === today) {
        
        // SALVAR HISTÓRICO
        if(appSettings.lastOpenedDate && unifiedDays[appSettings.lastOpenedDate]) {
            let history = JSON.parse(localStorage.getItem('adhd_history_tasks') || '[]');
            const validTasks = unifiedDays[appSettings.lastOpenedDate].filter(t => t.text.trim().length > 0);
            if(validTasks.length > 0) {
                history = history.filter(h => h.date !== appSettings.lastOpenedDate);
                history.push({ date: appSettings.lastOpenedDate, tasks: validTasks });
                if(history.length > 100) history.shift();
                localStorage.setItem('adhd_history_tasks', JSON.stringify(history));
            }
        }

        // CARREGA TAREFAS FUTURAS AGENDADAS PARA HOJE
        let futureTasks = JSON.parse(localStorage.getItem('adhd_future_tasks') || '[]');
        const todaysScheduled = futureTasks.filter(t => t.date === today);
        futureTasks = futureTasks.filter(t => t.date !== today);
        localStorage.setItem('adhd_future_tasks', JSON.stringify(futureTasks));

        todaysScheduled.forEach(ft => {
            let topPixels = 0;
            if(ft.time) {
                const parts = ft.time.split(':');
                if(parts.length === 2) {
                    const h = parseInt(parts[0], 10);
                    const m = parseInt(parts[1], 10);
                    if(h >= START_HOUR && h < END_HOUR) {
                        const totalMins = (h - START_HOUR) * 60 + m;
                        topPixels = totalMins * PIXELS_PER_MINUTE;
                    }
                }
            }
            unifiedDays[today].push({
                id: 't_' + Date.now() + Math.floor(Math.random() * 1000),
                text: ft.desc,
                top: topPixels,
                height: 60,
                colorClass: ft.urgency || 'urgency-none',
                isDone: false
            });
        });

        let yesterdayRate = -1;
        if(appSettings.lastOpenedDate && unifiedDays[appSettings.lastOpenedDate]) {
            const oldValid = unifiedDays[appSettings.lastOpenedDate].filter(t => t.text.trim().length > 0);
            if(oldValid.length > 0) {
                yesterdayRate = oldValid.filter(t => t.isDone).length / oldValid.length;
            }
        }

        appSettings.lastOpenedDate = today;
        saveSettings();
        localStorage.setItem('adhd_unified_days', JSON.stringify(unifiedDays));
        
        setTimeout(() => showWelcomeScreen(yesterdayRate), 600);
    }
    
    currentViewDate = dateStr;
    
    // Preparar o dia visualizado se não existir
    if(!unifiedDays[currentViewDate]) {
        let futureTasks = JSON.parse(localStorage.getItem('adhd_future_tasks') || '[]');
        const todaysScheduled = futureTasks.filter(t => t.date === currentViewDate);
        let freshDateBlocks = [];
        
        todaysScheduled.forEach(ft => {
            let topPixels = 0;
            if(ft.time) {
                const parts = ft.time.split(':');
                if(parts.length === 2) {
                    const h = parseInt(parts[0], 10);
                    const m = parseInt(parts[1], 10);
                    if(h >= START_HOUR && h < END_HOUR) {
                        const totalMins = (h - START_HOUR) * 60 + m;
                        topPixels = totalMins * PIXELS_PER_MINUTE;
                    }
                }
            }
            freshDateBlocks.push({
                id: 't_' + Date.now() + Math.floor(Math.random() * 1000),
                text: ft.desc,
                top: topPixels,
                height: 60,
                colorClass: ft.urgency || 'urgency-none',
                isDone: false
            });
        });
        
        unifiedDays[currentViewDate] = freshDateBlocks;
        localStorage.setItem('adhd_unified_days', JSON.stringify(unifiedDays));
    }
    
    agendaTasks = unifiedDays[currentViewDate] || [];
    
    // --- GARANTIR PRESENÇA DE ROTINAS EM TODOS OS DIAS (Auto-Injeção Segura) ---
    let addedAny = false;
    if(appSettings.fixedTasks) {
        appSettings.fixedTasks.forEach(rt => {
            if(rt.time) {
                // Check if already injected (prevent duplicate creation)
                const exists = agendaTasks.some(t => t.text === rt.name && t.isRoutine);
                if(!exists) {
                    let topPixels = 0;
                    const parts = rt.time.split(':');
                    if(parts.length === 2) {
                        const h = parseInt(parts[0], 10);
                        const m = parseInt(parts[1], 10);
                        if(h >= START_HOUR && h < END_HOUR) {
                            topPixels = ((h - START_HOUR) * 60 + m) * PIXELS_PER_MINUTE;
                        }
                    }
                    agendaTasks.push({
                        id: 't_rt_' + Date.now() + Math.random().toString(36).substr(2, 5),
                        text: rt.name,
                        top: topPixels,
                        height: 40,
                        colorClass: rt.colorClass || 'urgency-none',
                        isDone: false,
                        isRoutine: true
                    });
                    addedAny = true;
                }
            }
        });
    }

    if(addedAny) {
        unifiedDays[currentViewDate] = agendaTasks;
        localStorage.setItem('adhd_unified_days', JSON.stringify(unifiedDays));
    }
    
    if(currentViewDate === today) {
        localStorage.setItem('adhd_agenda_tasks', JSON.stringify(agendaTasks));
    }

    renderCurrentDate();
    renderAgendaTasks();
    
    const dp = document.getElementById('date-picker-input');
    if(dp) dp.value = currentViewDate;
}

function saveAgenda() {
    let unifiedDays = JSON.parse(localStorage.getItem('adhd_unified_days') || '{}');
    unifiedDays[currentViewDate] = agendaTasks;
    localStorage.setItem('adhd_unified_days', JSON.stringify(unifiedDays));
    
    const today = getTodayStr();
    if(currentViewDate === today) {
        localStorage.setItem('adhd_agenda_tasks', JSON.stringify(agendaTasks));
    }

    // Sincronizar com a nuvem se configurado
    if (appSettings.googleSyncUrl) {
        syncCloud('push');
    }
}

function createTaskElement(task) {
    // Liga a flag de Rotina em tarefas legadas para habilitar as melhorias de uso e renderização
    if (task.id && (task.id.startsWith('t_rt_') || task.id.startsWith('t_var_') || task.id.startsWith('fx_'))) {
        task.isRoutine = true;
    }

    const block = document.createElement('div');
    block.className = `task-block ${task.colorClass || 'urgency-none'} ${task.isDone ? 'is-done' : ''} ${task.isRoutine ? 'is-routine' : ''}`;

    block.style.top = `${task.top}px`;
    block.style.height = `${task.height}px`;
    block.dataset.id = task.id;

    // Time text based on top and height
    const startMins = task.top / PIXELS_PER_MINUTE;
    const endMins = (task.top + Math.max(task.height, 20)) / PIXELS_PER_MINUTE;
    
    const startH = Math.floor(startMins / 60) + START_HOUR;
    const startM = Math.floor(startMins % 60);
    const endH = Math.floor(endMins / 60) + START_HOUR;
    const endM = Math.floor(endMins % 60);

    const timeStr = `${startH.toString().padStart(2,'0')}:${startM.toString().padStart(2,'0')}`;

    const isR = task.isRoutine;

    block.innerHTML = `
        <div class="task-block-header">
            <div style="display:flex; gap: 8px; align-items:flex-start; flex:1;">
                <div style="display:flex; flex-direction:column; align-items:center;">
                    <input type="checkbox" class="task-done-cb" ${task.isDone ? 'checked' : ''} title="Concluir tarefa" ${isR ? 'style="width:20px;height:20px;"' : ''}>
                    ${isR ? `
                    <button class="delete-task-btn" title="Excluir" style="margin-top:6px; opacity:0.6;"><i data-lucide="trash-2" style="width:14px;height:14px;"></i></button>
                    ` : ''}
                </div>
                <div style="flex:1;">
                    <div style="display:flex; align-items:center; gap: 6px; margin-bottom: 2px;">
                        <span class="task-time-text">${timeStr}</span>
                        ${!isR ? `
                        <div class="urgency-matrix" style="flex-direction: row; gap: 4px;">
                            <button class="urgency-btn urgency-none" data-tooltip="Sem Urgência"></button>
                            <button class="urgency-btn urgency-green" data-tooltip="Baixa"></button>
                            <button class="urgency-btn urgency-yellow" data-tooltip="Média"></button>
                            <button class="urgency-btn urgency-red" data-tooltip="Alta"></button>
                        </div>
                        <button class="delete-task-btn" title="Excluir" style="margin-left:4px;"><i data-lucide="trash-2" style="width:14px;height:14px;"></i></button>
                        ` : ''}
                    </div>
                    <textarea class="task-input" placeholder="Nova tarefa..." ${isR ? 'readonly style="pointer-events:none; cursor:default; font-size:0.85rem;"' : ''}>${task.text}</textarea>
                </div>
            </div>
        </div>
    `;

    // Events inside block
    const textarea = block.querySelector('textarea');
    if(!isR) {
        textarea.addEventListener('input', (e) => {
            task.text = e.target.value;
            saveAgenda();
            // auto resize textarea visually?
            e.target.style.height = 'auto';
            e.target.style.height = (e.target.scrollHeight) + 'px';
        });
    }

    const checkbox = block.querySelector('.task-done-cb');
    checkbox.addEventListener('change', (e) => {
        task.isDone = e.target.checked;
        saveAgenda();
        if (task.isDone) {
            triggerReward(e);
            block.classList.add('is-done');
        } else {
            block.classList.remove('is-done');
        }
    });

    // Make the entire routine block clickable to easily toggle
    if(isR) {
        block.style.cursor = 'pointer';
        block.addEventListener('click', (e) => {
            if(e.target.closest('.delete-task-btn') || e.target === checkbox) return;
            checkbox.checked = !checkbox.checked;
            checkbox.dispatchEvent(new Event('change'));
        });
    }

    // Urgency buttons
    if(!isR) {
        const urgencies = block.querySelectorAll('.urgency-btn');
        urgencies.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation(); // prevent drag
                const classList = btn.className.split(' ');
                const urgClass = classList.find(c => c.startsWith('urgency-') && c !== 'urgency-btn');
                task.colorClass = urgClass;
                saveAgenda();
                renderAgendaTasks(); // Re-render to update colors
            });
        });
    }

    // Delete
    const delBtn = block.querySelector('.delete-task-btn');
    delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        agendaTasks = agendaTasks.filter(t => t.id !== task.id);
        saveAgenda();
        renderAgendaTasks();
    });

    // Resizing Handles
    if(!isR) {
        const handleTop = document.createElement('div');
        handleTop.className = 'resize-handle top';
        handleTop.addEventListener('mousedown', (e) => {
            isResizingBlock = true;
            resizingTask = task;
            resizeDirection = 'top';
            resizeStartY = e.clientY;
            initialTop = task.top;
            initialHeight = task.height;
            e.stopPropagation();
        });

        const handleBottom = document.createElement('div');
        handleBottom.className = 'resize-handle bottom';
        handleBottom.addEventListener('mousedown', (e) => {
            isResizingBlock = true;
            resizingTask = task;
            resizeDirection = 'bottom';
            resizeStartY = e.clientY;
            initialTop = task.top;
            initialHeight = task.height;
            e.stopPropagation();
        });

        block.appendChild(handleTop);
        block.appendChild(handleBottom);
    }

    return block;
}

function renderAgendaTasks() {
    // Clear old ones
    document.querySelectorAll('.task-block').forEach(e => e.remove());
    
    agendaTasks.forEach(task => {
        const el = createTaskElement(task);
        timeGrid.appendChild(el);
    });
    lucide.createIcons();
}

// ------ Click & Drag Logic ------
let isDraggingTime = false;
let startDragY = 0;

let isResizingBlock = false;
let resizingTask = null;
let resizeDirection = null;
let resizeStartY = 0;
let initialTop = 0;
let initialHeight = 0;

function setupEvents() {
    // Modal logic
    document.getElementById('open-settings-btn').addEventListener('click', () => modal.classList.remove('hidden'));
    document.getElementById('close-modal-btn').addEventListener('click', () => modal.classList.add('hidden'));
    
    // Aesthetic listeners
    document.querySelectorAll('.color-btn').forEach(b => {
        b.addEventListener('click', (e) => {
            document.querySelectorAll('.color-btn').forEach(btn => btn.classList.remove('active'));
            e.target.classList.add('active');
            appSettings.bgColor = e.target.dataset.bg;
            applySettingsToDOM();
        });
    });
    document.getElementById('theme-select').addEventListener('change', (e) => {
        appSettings.theme = e.target.value; applySettingsToDOM();
    });
    document.getElementById('font-select').addEventListener('change', (e) => {
        appSettings.font = e.target.value; applySettingsToDOM();
    });
    
    // Reward & Pet listeners
    document.getElementById('reward-type-select').addEventListener('change', (e) => appSettings.rewardType = e.target.value);
    document.getElementById('reward-mode-select').addEventListener('change', (e) => appSettings.rewardMode = e.target.value);
    const petSelect = document.getElementById('assistant-pet-select');
    if(petSelect) {
        petSelect.addEventListener('change', (e) => {
            appSettings.assistantPet = e.target.value; 
            applySettingsToDOM();
        });
    }

    // Save Settings
    document.getElementById('save-settings-btn').addEventListener('click', () => {
        const nameInput = document.getElementById('user-name-input');
        if(nameInput) appSettings.userName = nameInput.value.trim();
        const gcalInput = document.getElementById('gcal-email');
        if(gcalInput) appSettings.gcalEmail = gcalInput.value.trim();
        
        const syncInputURL = document.getElementById('sync-url-input');
        if(syncInputURL) appSettings.googleSyncUrl = syncInputURL.value.trim();

        saveSettings();
        applySettingsToDOM();
        renderCurrentDate();
        modal.classList.add('hidden');

        // Se acabou de colocar a URL, tenta um sync inicial (pull)
        if(appSettings.googleSyncUrl) {
            syncCloud('pull');
        }
    });

    document.getElementById('manual-sync-btn')?.addEventListener('click', () => {
        if(!appSettings.googleSyncUrl) {
            alert("Por favor, cole a URL do Script primeiro.");
            return;
        }
        syncCloud('pull');
    });

    // Google Calendar Logic
    const openGcalBtn = document.getElementById('open-gcal-btn');
    const closeGcalBtn = document.getElementById('close-gcal-btn');
    const gcalModal = document.getElementById('gcal-modal');
    const gcalIframe = document.getElementById('gcal-iframe');

    if(openGcalBtn && gcalModal && gcalIframe) {
        openGcalBtn.addEventListener('click', () => {
            if(appSettings.gcalEmail) {
                let src = appSettings.gcalEmail;
                if(src.includes('@') && !src.startsWith('http')) {
                    src = `https://calendar.google.com/calendar/embed?src=${encodeURIComponent(src)}`;
                }
                gcalIframe.src = src;
                gcalModal.classList.remove('hidden');
            }
        });
        closeGcalBtn.addEventListener('click', () => {
            gcalModal.classList.add('hidden');
            gcalIframe.src = ''; // Clean up memory
        });
    }

    document.getElementById('add-fixed-task-btn')?.addEventListener('click', addFixedTask);
    document.getElementById('add-temp-task-btn')?.addEventListener('click', addTempTask);

    // Sync Status Click (Manual Pull)
    document.getElementById('cloud-sync-status-btn')?.addEventListener('click', () => {
        if(appSettings.googleSyncUrl) syncCloud('pull');
    });

    // Time Grid Click & Drag Create
    timeGrid.addEventListener('mousedown', (e) => {
        if(e.target !== timeGrid) return; // Only if clicking exactly on grid (empty space)
        
        isDraggingTime = true;
        const rect = timeGrid.getBoundingClientRect();
        startDragY = e.clientY - rect.top;
        
        // Snap to 15 mins (20px)
        startDragY = Math.floor(startDragY / 20) * 20;

        dragBox.style.top = `${startDragY}px`;
        dragBox.style.height = `20px`; // min height
        dragBox.classList.remove('hidden');
    });

    window.addEventListener('mousemove', (e) => {
        if(isResizingBlock && resizingTask) {
            const block = document.querySelector(`.task-block[data-id="${resizingTask.id}"]`);
            if(!block) return;
            
            const delta = e.clientY - resizeStartY;
            let newTop = initialTop;
            let newHeight = initialHeight;

            if(resizeDirection === 'bottom') {
                newHeight = initialHeight + delta;
                newHeight = Math.max(20, Math.floor(newHeight / 20) * 20); // mín 15 min
                
                if(!resizingTask.isRoutine) {
                    const others = agendaTasks.filter(t => t.id !== resizingTask.id && !t.isRoutine && t.top >= initialTop);
                    if(others.length > 0) {
                        const minTop = Math.min(...others.map(t => t.top));
                        if(newTop + newHeight > minTop) newHeight = minTop - newTop;
                    }
                }
            } else if(resizeDirection === 'top') {
                newTop = initialTop + delta;
                newTop = Math.max(0, Math.floor(newTop / 20) * 20);
                newHeight = initialHeight - (newTop - initialTop);
                
                if(newHeight < 20) {
                    newTop = initialTop + (initialHeight - 20);
                    newHeight = 20;
                }
                
                if(!resizingTask.isRoutine) {
                    const others = agendaTasks.filter(t => t.id !== resizingTask.id && !t.isRoutine && t.top < initialTop);
                    if(others.length > 0) {
                        const maxBottom = Math.max(...others.map(t => t.top + t.height));
                        if(newTop < maxBottom) {
                            newTop = maxBottom;
                            newHeight = (initialTop + initialHeight) - newTop;
                        }
                    }
                }
            }

            resizingTask.top = newTop;
            resizingTask.height = newHeight;
            block.style.top = `${newTop}px`;
            block.style.height = `${newHeight}px`;

            const startMins = newTop / PIXELS_PER_MINUTE;
            const startH = Math.floor(startMins / 60) + START_HOUR;
            const startM = Math.floor(startMins % 60);
            const timeStr = `${startH.toString().padStart(2,'0')}:${startM.toString().padStart(2,'0')}`;
            if(block.querySelector('.task-time-text')) block.querySelector('.task-time-text').textContent = timeStr;
            return;
        }

        if(!isDraggingTime) return;
        const rect = timeGrid.getBoundingClientRect();
        let currentY = e.clientY - rect.top;
        
        // Snap logic
        currentY = Math.max(0, currentY); // limit top
        currentY = Math.floor(currentY / 20) * 20;

        if (currentY > startDragY) {
            dragBox.style.top = `${startDragY}px`;
            let h = currentY - startDragY + 20;
            dragBox.style.height = `${h}px`;
        } else {
            dragBox.style.top = `${currentY}px`;
            dragBox.style.height = `${startDragY - currentY + 20}px`;
        }
    });

    window.addEventListener('mouseup', (e) => {
        if(isResizingBlock) {
            isResizingBlock = false;
            resizingTask = null;
            saveAgenda();
            renderAgendaTasks(); // Restaura indices/ordens se precisar
            return;
        }

        if(!isDraggingTime) return;
        isDraggingTime = false;
        dragBox.classList.add('hidden');

        const top = parseInt(dragBox.style.top);
        const height = parseInt(dragBox.style.height);

        // Create new task
        const newTask = {
            id: 't_' + Date.now(),
            text: '',
            top: top,
            height: Math.max(height, 40), // min size structurally for text/buttons
            colorClass: 'urgency-none',
            isDone: false
        };

        agendaTasks.push(newTask);
        saveAgenda();
        renderAgendaTasks();

        // Focus the newly created textarea
        setTimeout(() => {
            const block = document.querySelector(`.task-block[data-id="${newTask.id}"]`);
            if(block) block.querySelector('.task-input').focus();
        }, 50);
    });

    // Drag and drop from Fixed Bank to Time Grid
    // Let's implement HTML5 basic drag over grid
    timeGrid.addEventListener('dragover', (e) => {
        e.preventDefault(); // allow drop
    });

    timeGrid.addEventListener('drop', (e) => {
        e.preventDefault();
        const taskText = e.dataTransfer.getData('text/plain');
        if(!taskText) return;

        const rect = timeGrid.getBoundingClientRect();
        let dropY = e.clientY - rect.top;
        dropY = Math.floor(dropY / 20) * 20; // snap

        const newTask = {
            id: 't_' + Date.now(),
            text: taskText,
            top: dropY,
            height: 60, // default 45 mins height for a dropped task
            colorClass: 'urgency-none',
            isDone: false,
            isRoutine: true
        };

        agendaTasks.push(newTask);
        saveAgenda();
        renderAgendaTasks();
    });
}

// ------ Fixed Bank & Onboarding List ------
function renderSettingsFixedTasks() {
    const list = document.getElementById('settings-fixed-tasks-list');
    list.innerHTML = '';
    appSettings.fixedTasks.forEach(task => {
        const li = document.createElement('li');
        let info = task.time ? `🕒 ${task.time}` : '';
        li.innerHTML = `
            <span>${task.name} <small style="color:var(--text-muted)">${info}</small></span>
            <button onclick="removeFixedTask('${task.id}')" style="background:none;border:none;color:var(--pastel-red);cursor:pointer;"><i data-lucide="trash-2" style="width:16px;height:16px;"></i></button>
        `;
        list.appendChild(li);
    });
    lucide.createIcons();
}

function renderFixedBank() {
    fixedBank.innerHTML = '';
    appSettings.fixedTasks.forEach(t => {
        const el = document.createElement('div');
        el.className = 'fixed-task-chip';
        el.draggable = true;
        el.textContent = t.name;
        
        el.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('text/plain', t.name);
            e.dataTransfer.effectAllowed = 'copy';
        });

        // Fallback for click (creates it at the earliest available slot)
        el.addEventListener('click', () => {
             let dropY = 0;
             if(agendaTasks.length > 0) {
                 const tops = agendaTasks.map(tk => tk.top + tk.height);
                 dropY = Math.max(...tops);
             }
             const newTask = {
                id: 't_' + Date.now(),
                text: t.name,
                top: dropY,
                height: 60,
                colorClass: 'urgency-none',
                isDone: false,
                isRoutine: true
            };
            agendaTasks.push(newTask);
            saveAgenda();
            renderAgendaTasks();
        });

        fixedBank.appendChild(el);
    });
}

function addFixedTask() {
    const name = document.getElementById('new-fixed-task-name').value.trim();
    const time = document.getElementById('new-fixed-task-time').value;
    const color = document.getElementById('new-fixed-task-urgency') ? document.getElementById('new-fixed-task-urgency').value : 'urgency-none';
    if(!name) return;
    
    appSettings.fixedTasks.push({
        id: 'fx_' + Date.now(),
        name: name,
        time: time,
        colorClass: color
    });
    // Acionar recarregamento que forçará a injeção imediata segura!
    saveSettings();
    loadAgendaForDate(currentViewDate);
    document.getElementById('new-fixed-task-time').value = '';
    saveSettings();
    renderSettingsFixedTasks();
    renderFixedBank();
}

function addTempTask() {
    const name = document.getElementById('temp-name').value.trim();
    const time = document.getElementById('temp-time').value;
    const startDate = document.getElementById('temp-start').value;
    const endDate = document.getElementById('temp-end').value;
    const color = document.getElementById('temp-urgency') ? document.getElementById('temp-urgency').value : 'urgency-yellow';

    if(!name || !startDate || !endDate) return;

    let unifiedDays = JSON.parse(localStorage.getItem('adhd_unified_days') || '{}');
    
    const start = new Date(startDate + 'T00:00:00');
    const end = new Date(endDate + 'T23:59:59');

    let topPixels = 0;
    if(time) {
        const parts = time.split(':');
        if(parts.length === 2) {
            const h = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10);
            if(h >= START_HOUR && h < END_HOUR) {
                topPixels = ((h - START_HOUR) * 60 + m) * PIXELS_PER_MINUTE;
            }
        }
    }

    let injectedStr = [];
    for(let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        const dateStr = d.toISOString().split('T')[0];
        if(!unifiedDays[dateStr]) unifiedDays[dateStr] = [];
        unifiedDays[dateStr].push({
            id: 't_var_' + Date.now() + Math.random().toString(36).substr(2, 5),
            text: name,
            top: topPixels,
            height: 40,
            colorClass: color, // destaque visual ou a cor selecionada
            isDone: false,
            isRoutine: true
        });
        injectedStr.push(dateStr);
    }

    localStorage.setItem('adhd_unified_days', JSON.stringify(unifiedDays));

    // Reload UI if we are looking at one of impacted days
    if(injectedStr.includes(currentViewDate)) {
        agendaTasks = unifiedDays[currentViewDate];
        saveAgenda();
        renderAgendaTasks();
    }

    document.getElementById('temp-name').value = '';
    document.getElementById('temp-time').value = '';
    document.getElementById('temp-start').value = '';
    document.getElementById('temp-end').value = '';
    
    const modal = document.getElementById('onboarding-modal');
    if(modal) modal.classList.add('hidden');
    alert('Agendamentos inseridos com sucesso em todos os dias do período!');
}

window.removeFixedTask = function(id) {
    appSettings.fixedTasks = appSettings.fixedTasks.filter(f => f.id !== id);
    saveSettings();
    renderSettingsFixedTasks();
    renderFixedBank();
}

// ------ Dopamine / Rewards Logics ------
function triggerReward(event) {
    const { rewardMode, rewardType } = appSettings;
    
    // Get checkbox position for visual anchor
    const rect = event.target.getBoundingClientRect();
    const x = (rect.left + rect.width / 2) / window.innerWidth;
    const y = (rect.top + rect.height / 2) / window.innerHeight;

    // Visual
    if (rewardMode === 'ambos' || rewardMode === 'visual') {
        if (rewardType === 'palmas') {
            confetti({
                particleCount: 100,
                spread: 70,
                origin: { x, y }
            });
        } else if (rewardType === 'presente') {
            spawnFloatingIcon('🎁', event.clientX, event.clientY);
        } else if (rewardType === 'cookie') {
            spawnFloatingIcon('🍪', event.clientX, event.clientY);
        }
    }

    // Audio (Sintetizador Nativo Offline)
    if (rewardMode === 'ambos' || rewardMode === 'sonoro') {
        playRewardSound(rewardType);
    }
}

let sysAudioCtx = null;
function playRewardSound(type) {
    if (!sysAudioCtx) sysAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (sysAudioCtx.state === 'suspended') sysAudioCtx.resume();
    
    if (type === 'cookie') {
        const t = sysAudioCtx.currentTime;
        const dur = 0.15;
        const osc = sysAudioCtx.createOscillator();
        osc.type = 'square'; // Textura 'crunch' retrô
        osc.frequency.setValueAtTime(150, t);
        osc.frequency.exponentialRampToValueAtTime(10, t + dur);
        
        const gain = sysAudioCtx.createGain();
        gain.gain.setValueAtTime(0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.01, t + dur);
        
        osc.connect(gain);
        gain.connect(sysAudioCtx.destination);
        osc.start(t);
        osc.stop(t + dur);
        
    } else if (type === 'presente') {
        const t = sysAudioCtx.currentTime;
        // Arpejo Mágico
        [600, 900, 1200].forEach((freq, i) => {
            const osc = sysAudioCtx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const gain = sysAudioCtx.createGain();
            gain.gain.setValueAtTime(0, t + i*0.08);
            gain.gain.linearRampToValueAtTime(0.3, t + i*0.08 + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.01, t + i*0.08 + 0.5);
            osc.connect(gain);
            gain.connect(sysAudioCtx.destination);
            osc.start(t + i*0.08);
            osc.stop(t + i*0.08 + 0.6);
        });
        
    } else if (type === 'palmas') {
        // Som de celebração estilo chiado de aplausos
        const bufferSize = sysAudioCtx.sampleRate * 2.0; 
        const buffer = sysAudioCtx.createBuffer(1, bufferSize, sysAudioCtx.sampleRate);
        const data = buffer.getChannelData(0);
        for(let i=0; i<bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * 0.8; 
        }
        const noise = sysAudioCtx.createBufferSource();
        noise.buffer = buffer;
        const filter = sysAudioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1000; 
        noise.connect(filter);
        const gain = sysAudioCtx.createGain();
        const t = sysAudioCtx.currentTime;
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.5, t + 0.2);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 2.0);
        filter.connect(gain);
        gain.connect(sysAudioCtx.destination);
        noise.start(t);
    }
}

function spawnFloatingIcon(emoji, x, y) {
    const layer = document.getElementById('animation-layer');
    if(!layer) return;
    const el = document.createElement('div');
    el.className = 'floating-cookie';
    el.textContent = emoji;
    // Posição ajustada: ligeiramente à direita e bem abaixo do ponteiro pra não cortar no topo
    el.style.left = `${x + 10}px`; 
    el.style.top = `${y + 20}px`;
    layer.appendChild(el);
    setTimeout(() => el.remove(), 2500);
}

// ------ Tarefas Futuras Logic ------
function setupFutureTaskEvents() {
    const fab = document.getElementById('future-task-fab');
    const modal = document.getElementById('future-task-modal');
    if(!fab || !modal) return;
    
    const closeBtn = document.getElementById('close-future-modal-btn');
    const saveBtn = document.getElementById('save-future-task-btn');
    const urgencyBtns = document.querySelectorAll('#future-urgency-selector .urgency-btn');

    let selectedUrgency = 'urgency-none';

    fab.addEventListener('click', () => {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        document.getElementById('future-task-date').value = tomorrow.toISOString().split('T')[0];
        document.getElementById('future-task-desc').value = '';
        document.getElementById('future-task-time').value = '10:00';
        
        urgencyBtns.forEach(b => b.classList.remove('active'));
        const urgencyNoneBtn = document.querySelector('#future-urgency-selector .urgency-none');
        if(urgencyNoneBtn) urgencyNoneBtn.classList.add('active');
        selectedUrgency = 'urgency-none';

        modal.classList.remove('hidden');
    });

    closeBtn.addEventListener('click', () => modal.classList.add('hidden'));

    urgencyBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            urgencyBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            selectedUrgency = e.target.dataset.urgency;
        });
    });

    saveBtn.addEventListener('click', () => {
        const desc = document.getElementById('future-task-desc').value.trim();
        const date = document.getElementById('future-task-date').value;
        const time = document.getElementById('future-task-time').value;

        if(!desc || !date) {
            alert('Por favor, preencha a descrição e a data!');
            return;
        }

        const futureTasks = JSON.parse(localStorage.getItem('adhd_future_tasks') || '[]');
        futureTasks.push({ desc, date, time, urgency: selectedUrgency });
        localStorage.setItem('adhd_future_tasks', JSON.stringify(futureTasks));

        modal.classList.add('hidden');
        
        spawnFloatingIcon('🗓️', window.innerWidth - 80, window.innerHeight - 80);
    });
}

// ------ Assistant Pet Logic ------
function setupAssistantEvents() {
    const fab = document.getElementById('assistant-fab');
    const modal = document.getElementById('assistant-modal');
    if(!fab || !modal) return;
    
    const closeBtn = document.getElementById('close-assistant-modal-btn');
    const searchInput = document.getElementById('assistant-search-input');
    const resultsList = document.getElementById('assistant-results');

    fab.addEventListener('click', () => {
        searchInput.value = '';
        resultsList.innerHTML = '<li style="color:var(--text-muted); font-size:0.85rem; border:none; text-align:center;">Digite algo para pesquisar nas tarefas registradas.</li>';
        modal.classList.remove('hidden');
        setTimeout(() => searchInput.focus(), 100);
    });

    closeBtn.addEventListener('click', () => modal.classList.add('hidden'));

    searchInput.addEventListener('input', (e) => {
        const rawQuery = e.target.value.toLowerCase().trim();
        if(rawQuery.length < 2) {
            resultsList.innerHTML = '<li style="color:var(--text-muted); font-size:0.85rem; border:none; text-align:center;">Continue digitando para pesquisar...</li>';
            return;
        }

        // Pseudo-IA: Filtro de Palavras Irrelevantes (Stop Words)
        const stopWords = ['quando','foi','a','o','as','os','um','uma','uns','umas','última','ultima','vez','que','eu','fui','no','na','nos','nas','de','do','da','dos','das','em','com','por','para','fiz','realizei','ache','busque','encontre','qual','quais','onde','como', 'mim', 'meu', 'minha', 'o', 'q'];
        
        let words = rawQuery.replace(/[?!,.]/g, '').split(/\s+/);
        let keywords = words.filter(w => !stopWords.includes(w) && w.length > 2); // Exclui palavras de 1/2 len sem significado

        // Se o usuário só digitou palavras comuns ou nome curto, faz fall-back para a frase crua
        if(keywords.length === 0) keywords = words;

        let history = JSON.parse(localStorage.getItem('adhd_history_tasks') || '[]');
        let matches = [];

        // Helper para calcular a pontuação de relevância (Quantas keywords a tarefa possui)
        function getScore(text) {
            let s = 0;
            const lowerText = text.toLowerCase();
            keywords.forEach(kw => {
                if(lowerText.includes(kw)) s++;
            });
            return s;
        }

        // Verifica no passado
        history.forEach(day => {
            day.tasks.forEach(t => {
                const score = getScore(t.text);
                if(score > 0) matches.push({ score, text: t.text, date: day.date, status: t.isDone ? 'Concluída ✅' : 'Esquecida ❌' });
            });
        });

        // Verifica no dia de hoje
        agendaTasks.forEach(t => {
            const score = getScore(t.text);
            if(score > 0) matches.push({ score, text: t.text, date: 'Hoje (Atual)', status: t.isDone ? 'Concluída ✅' : 'Pendente ⏳' });
        });

        // Verifica nas agendadas para o futuro
        let future = JSON.parse(localStorage.getItem('adhd_future_tasks') || '[]');
        future.forEach(t => {
            const score = getScore(t.desc);
            if(score > 0) matches.push({ score, text: t.desc, date: t.date + ' (Futuro)', status: 'Agendada 🗓️' });
        });

        if(matches.length === 0) {
            resultsList.innerHTML = `<li style="color:var(--text-muted); font-size:0.85rem; border:none; text-align:center;">Não achei nada sobre <b>"${keywords.join(' ')}"</b>. Tente outras palavras!</li>`;
        } else {
            resultsList.innerHTML = '';
            
            // Ordena pela maior pontuação. Se der empate, as mais recentes do array tendem a ficar
            matches.sort((a,b) => b.score - a.score);
            
            // Título amigável conversacional do Pet
            const petMsg = document.createElement('li');
            petMsg.style.cssText = "color:var(--text-color); font-weight:600; font-size:0.9rem; border:none; padding-bottom:0.5rem;";
            petMsg.textContent = `Achei isso sobre "${keywords.join(', ')}":`;
            resultsList.appendChild(petMsg);

            matches.forEach(m => {
                const li = document.createElement('li');
                li.innerHTML = `
                    <div style="flex:1;">
                        <span style="font-weight:500;">${m.text}</span><br>
                        <small style="color:var(--text-muted);">${m.date}</small>
                    </div>
                    <span style="font-size:0.8rem;">${m.status}</span>
                `;
                resultsList.appendChild(li);
            });
        }
    });
}

// ------ Achievements Logic ------
const ACHIEVEMENTS = [
    { days: 1, icon: '🥉', title: 'Start!', desc: '1º Dia de Foco.' },
    { days: 3, icon: '🔥', title: 'Aquecimento', desc: '3 dias no controle.' },
    { days: 7, icon: '🥈', title: '1 Semana', desc: 'Uma semana inteira!' },
    { days: 15, icon: '🥇', title: 'Hábito Formado', desc: '15 dias de sucesso.' },
    { days: 21, icon: '🏆', title: 'Desbloqueio', desc: 'A barreira dos 21 dias.' },
    { days: 30, icon: '💎', title: 'Diamante', desc: '1 mês ininterrupto!' },
    { days: 60, icon: '👑', title: 'Imparável', desc: '2 meses dominando.' },
    { days: 100, icon: '🌟', title: 'Centenário', desc: '100 dias na jornada.' }
];

function trackActiveDaysAndAchievements() {
    const today = new Date().toISOString().split('T')[0];
    let activeDays = JSON.parse(localStorage.getItem('adhd_active_days') || '[]');
    let isNewDay = false;

    if(!activeDays.includes(today)) {
        activeDays.push(today);
        localStorage.setItem('adhd_active_days', JSON.stringify(activeDays));
        isNewDay = true;
    }

    const totalDays = activeDays.length;

    // Se bateu uma meta JUSTAMENTE hoje, faz uma festa
    if(isNewDay) {
        const earnedToday = ACHIEVEMENTS.find(a => a.days === totalDays);
        if(earnedToday) {
            setTimeout(() => {
                if(typeof confetti !== 'undefined') {
                    confetti({ particleCount: 200, spread: 90, zIndex: 9999 });
                }
                alert(`VITÓRIA! 🎉 Você ganhou uma nova medalha:\n\n${earnedToday.icon} ${earnedToday.title}\n${earnedToday.desc}`);
            }, 1000);
        }
    }

    // Eventos do Modal
    const modal = document.getElementById('achievements-modal');
    const btn = document.getElementById('open-achievements-btn');
    const closeBtn = document.getElementById('close-achievements-modal-btn');
    const container = document.getElementById('achievements-list');
    const display = document.getElementById('total-days-display');

    if(!modal || !btn) return;

    btn.addEventListener('click', () => {
        display.textContent = totalDays;
        container.innerHTML = '';
        
        ACHIEVEMENTS.forEach(ach => {
            const unlocked = totalDays >= ach.days;
            const el = document.createElement('div');
            el.className = `medal-item ${unlocked ? '' : 'medal-locked'}`;
            el.innerHTML = `
                <div class="medal-icon">${ach.icon}</div>
                <div class="medal-title">${ach.title}</div>
                <div class="medal-desc">${unlocked ? ach.desc : `Faltam ${ach.days - totalDays} dias`}</div>
            `;
            container.appendChild(el);
        });

        modal.classList.remove('hidden');
    });

    closeBtn.addEventListener('click', () => modal.classList.add('hidden'));
}

// ------ Date Navigation System ------
function showWelcomeScreen(yesterdayRate) {
    const modal = document.getElementById('welcome-modal');
    const title = document.getElementById('welcome-title');
    const phrase = document.getElementById('welcome-phrase');
    const box = document.getElementById('welcome-yesterday-box');
    const msg = document.getElementById('welcome-yesterday-msg');
    const closeBtn = document.getElementById('close-welcome-btn');
    
    if(!modal || !title) return;
    
    // Greeting
    const hour = new Date().getHours();
    let gretting = 'Bom dia';
    if(hour >= 12 && hour < 18) gretting = 'Boa tarde';
    else if(hour >= 18) gretting = 'Boa noite';
    
    let namePart = appSettings.userName ? `, ${appSettings.userName}!` : '!';
    title.textContent = `${gretting}${namePart}`;
    
    // Phrases
    const phrases = [
        "Acredite, um passo de cada vez é o suficiente.",
        "Você não precisa ser perfeito, apenas consistente.",
        "Seu ritmo é o ritmo certo.",
        "Hoje é uma nova tela em branco.",
        "Grandes jornadas começam com um simples bloco de foco.",
        "Lembre-se: feito é melhor que perfeito.",
        "Não se sobrecarregue. Qual o passo mais fácil de agora?",
        "Toda pequena vitória conta."
    ];
    phrase.textContent = `"${phrases[Math.floor(Math.random() * phrases.length)]}"`;
    
    // Yesterday analysis
    box.style.display = 'none';
    if(yesterdayRate >= 0) {
        box.style.display = 'block';
        if(yesterdayRate >= 0.8) {
            msg.textContent = "Uau! Ontem você concluiu quase tudo! Aqui está seu troféu por um dia incrível! 🏆";
            setTimeout(() => {
                if(typeof confetti !== 'undefined') confetti({ particleCount: 150, zIndex: 10000 });
                playRewardSound('palmas');
            }, 600);
        } else if(yesterdayRate >= 0.4) {
            msg.textContent = "Ontem você adiantou uma boa parte do seu dia. Vamos manter o ritmo hoje! 🔥";
        } else {
            msg.textContent = "Ontem foi um dia de aprendizado. Hoje é uma nova chance para fazer acontecer! 🌟";
        }
    }
    
    modal.classList.remove('hidden');
    closeBtn.onclick = () => modal.classList.add('hidden');
}

function setupDateNavEvents() {
    const prevBtn = document.getElementById('prev-day-btn');
    const nextBtn = document.getElementById('next-day-btn');
    const picker = document.getElementById('date-picker-input');

    if(!prevBtn || !nextBtn || !picker) return;

    function changeDateBy(daysOffset) {
        if(!currentViewDate) currentViewDate = getTodayStr();
        const parts = currentViewDate.split('-');
        let d = new Date(parts[0], parts[1] - 1, parts[2]);
        d.setDate(d.getDate() + daysOffset);
        
        const newDObj = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
        const newStr = newDObj.toISOString().split('T')[0];
        loadAgendaForDate(newStr);
        // Refresh icons cause we reset DOM
        if (typeof lucide !== 'undefined') lucide.createIcons();
    }

    prevBtn.addEventListener('click', () => changeDateBy(-1));
    nextBtn.addEventListener('click', () => changeDateBy(1));
    
    picker.addEventListener('change', (e) => {
        if(e.target.value) {
            loadAgendaForDate(e.target.value);
            if (typeof lucide !== 'undefined') lucide.createIcons();
        }
    });

    const displaySpan = document.getElementById('current-date-display');
    if(displaySpan) {
        displaySpan.addEventListener('click', () => {
            try {
                picker.showPicker();
            } catch(e) {
                picker.focus();
                picker.click();
            }
        });
    }
}

// ------ Cloud Sync Logic ------
async function syncCloud(action = 'pull') {
    if (!appSettings.googleSyncUrl) return;
    
    const syncStatusBtn = document.getElementById('cloud-sync-status-btn');
    if(syncStatusBtn) syncStatusBtn.style.opacity = "0.3";

    try {
        if (action === 'push') {
            const unifiedDays = JSON.parse(localStorage.getItem('adhd_unified_days') || '{}');
            const data = {
                settings: appSettings,
                days: unifiedDays,
                lastUpdate: Date.now()
            };
            
            // Usamos beacon ou fetch sem esperar retorno para PUSH para ser rápido
            await fetch(appSettings.googleSyncUrl, {
                method: 'POST',
                mode: 'no-cors',
                cache: 'no-cache',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
        } 
        else if (action === 'pull') {
            const response = await fetch(appSettings.googleSyncUrl);
            const cloudData = await response.json();
            
            if (cloudData && cloudData.days) {
                localStorage.setItem('adhd_unified_days', JSON.stringify(cloudData.days));
                if (cloudData.settings) {
                    // Mantemos as preferências de cores/temas locais, mas sincronizamos o resto
                    const { userName, fixedTasks, gcalEmail, googleSyncUrl } = cloudData.settings;
                    appSettings = { ...appSettings, userName, fixedTasks, gcalEmail, googleSyncUrl };
                    saveSettings();
                }
                // Recarregar a agenda atual
                checkAutoTasksAndLoadAgenda();
                applySettingsToDOM();
                renderAgendaTasks();
                renderFixedBank();
            }
        }
    } catch (err) {
        console.warn('Erro na sincronia:', err);
    } finally {
        if(syncStatusBtn) syncStatusBtn.style.opacity = "1";
    }
}

// Start
document.addEventListener('DOMContentLoaded', init);
