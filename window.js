document.addEventListener('DOMContentLoaded', () => {
    // -------------------------------------------------------------
    // ELEMENTS
    // -------------------------------------------------------------
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const taskForm = document.getElementById('task-form');
    const statusMessage = document.getElementById('status-message');
    const taskListElement = document.getElementById('task-list');
    const upcomingListElement = document.getElementById('upcoming-list');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    const saveSettingsBtn = document.getElementById('save-settings-btn');
    const snoozeDurationInput = document.getElementById('snooze-duration');
    const settingsStatus = document.getElementById('settings-status');
    const exportBtn = document.getElementById('export-btn');
    const importBtn = document.getElementById('import-btn');
    const importFile = document.getElementById('import-file');

    
    // PIN Enhancement Elements
    const createPinBtn = document.getElementById('create-pin-btn');
    const forgotPinBtn = document.getElementById('forgot-pin-btn');
    const emailVerificationModal = document.getElementById('email-verification-modal');
    const verifyingEmailSpan = document.getElementById('verifying-email');
    const emailCodeError = document.getElementById('email-code-error');
    const submitEmailCodeBtn = document.getElementById('submit-email-code-btn');
    const cancelEmailVerificationBtn = document.getElementById('cancel-email-verification-btn');
    const setupPinEmail = document.getElementById('setup-pin-email');

    const taskTitleInput = document.getElementById('task-title');

    // Edit Form Elements
    const editTaskIdInput = document.getElementById('edit-task-id');
    const saveTaskBtn = document.getElementById('save-task-btn');
    const cancelEditBtn = document.getElementById('cancel-edit-btn');

    // -------------------------------------------------------------
    // STATE
    // -------------------------------------------------------------
    let is24Hour = false;
    let datePicker;
    let userPin = null;
    let recoveryEmail = null;
    let generatedCode = null;
    let pinVerificationAction = null; // 'create', 'reset', 'forgot'
    let pendingAction = null;
    let otpContext = null;
    let pendingPinSave = null;

    // -------------------------------------------------------------
    // INITIALIZATION
    // -------------------------------------------------------------
    chrome.storage.local.get(['snoozeMinutes', 'snoozeCount', 'userPin', 'recoveryEmail', 'isSyncEnabled', 'pendingOtpState'], (result) => {
        if (result.snoozeMinutes) snoozeDurationInput.value = result.snoozeMinutes;
        const snoozeCountInput = document.getElementById('snooze-count');
        if (result.snoozeCount && snoozeCountInput) snoozeCountInput.value = result.snoozeCount;

        userPin = result.userPin || null;
        recoveryEmail = result.recoveryEmail || null;
        updatePinButtons();

        initDatePickers();
        loadHistory();

        if (result.pendingOtpState) {
            const state = result.pendingOtpState;
            if (Date.now() - state.timestamp < 15 * 60 * 1000) {
                otpContext = state.otpContext;
                generatedCode = state.generatedCode;
                pendingPinSave = state.pendingPinSave;
                
                if (verifyingEmailSpan) verifyingEmailSpan.textContent = state.email;
                if (emailVerificationModal) emailVerificationModal.classList.remove('hidden');
                
                const settingsTab = document.querySelector('[data-tab="settings"]');
                if (settingsTab) settingsTab.click();
            } else {
                chrome.storage.local.remove('pendingOtpState');
            }
        }
    });

    // -------------------------------------------------------------
    // HELPERS
    // -------------------------------------------------------------
    function updatePinButtons() {
        const changeBtn = document.getElementById('change-pin-btn');
        if (userPin) {
            if (createPinBtn) createPinBtn.classList.add('hidden');
            if (changeBtn) changeBtn.classList.remove('hidden');
            if (forgotPinBtn) forgotPinBtn.classList.remove('hidden');
        } else {
            if (createPinBtn) createPinBtn.classList.remove('hidden');
            if (changeBtn) changeBtn.classList.add('hidden');
            if (forgotPinBtn) forgotPinBtn.classList.add('hidden');
        }
    }

    function getStorage() { return chrome.storage.local; }

    function fetchTasks(callback) {
        getStorage().get(['tasks'], (result) => {
            callback(result.tasks || []);
        });
    }

    function saveTasks(tasks, callback) {
        getStorage().set({ tasks: tasks }, callback);
    }

    function initDatePickers() {
        if (datePicker) datePicker.destroy();

        datePicker = flatpickr("#task-date", {
            allowInput: false,
            minDate: "today",
            dateFormat: "d/m/Y",
            clickOpens: true
        });

        try {
            mdtimepicker('#task-time', 'destroy');
        } catch (e) { }

        mdtimepicker('#task-time', {
            theme: 'dark',
            is24hour: false,
            clearBtn: true,
            format: 'hh:mm tt'
        });
    }

    function showStatus(text, type) {
        statusMessage.textContent = text;
        statusMessage.style.color = type === 'error' ? '#f87171' : '#64ffda';
        statusMessage.classList.remove('hidden');
        setTimeout(() => statusMessage.classList.add('hidden'), 3000);
    }

    function resetForm() {
        taskForm.reset();
        editTaskIdInput.value = '';
        saveTaskBtn.textContent = 'Save Reminder';
        cancelEditBtn.classList.add('hidden');
        if (datePicker) datePicker.clear();
        try {
            mdtimepicker('#task-time', 'setValue', '');
        } catch (e) { }
    }

    function showCustomDialog({ title, message, showCancel = false, onConfirm = null, onCancel = null }) {
        const modal = document.getElementById('custom-dialog-modal');
        const titleEl = document.getElementById('custom-dialog-title');
        const messageEl = document.getElementById('custom-dialog-message');
        const okBtn = document.getElementById('custom-dialog-ok');
        const cancelBtn = document.getElementById('custom-dialog-cancel');

        titleEl.textContent = title || 'Notification';
        messageEl.textContent = message || '';
        
        if (showCancel) {
            cancelBtn.classList.remove('hidden');
        } else {
            cancelBtn.classList.add('hidden');
        }

        // Remove old listeners to prevent stacking
        const newOkBtn = okBtn.cloneNode(true);
        const newCancelBtn = cancelBtn.cloneNode(true);
        okBtn.parentNode.replaceChild(newOkBtn, okBtn);
        cancelBtn.parentNode.replaceChild(newCancelBtn, cancelBtn);

        newOkBtn.addEventListener('click', () => {
            modal.classList.add('hidden');
            if (onConfirm) onConfirm();
        });

        newCancelBtn.addEventListener('click', () => {
            modal.classList.add('hidden');
            if (onCancel) onCancel();
        });

        modal.classList.remove('hidden');
    }

    // -------------------------------------------------------------
    // TAB SWITCHING
    // -------------------------------------------------------------
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));

            btn.classList.add('active');
            const targetTab = document.getElementById(btn.dataset.tab);
            targetTab.classList.add('active');

            if (btn.dataset.tab === 'history' || btn.dataset.tab === 'upcoming') {
                loadHistory();
            }
        });
    });

    // -------------------------------------------------------------
    // TASK MANAGEMENT
    // -------------------------------------------------------------
    taskForm.addEventListener('submit', (e) => {
        e.preventDefault();

        const title = taskTitleInput.value.trim();
        const taskText = document.getElementById('task-text').value.trim();
        const taskDate = document.getElementById('task-date').value;
        const taskTime = document.getElementById('task-time').value;

        if (!title || !taskText || !taskDate || !taskTime) {
            showStatus('Please fill in all fields.', 'error');
            return;
        }

        const dateObj = datePicker.selectedDates[0];
        if (!dateObj) {
            showStatus('Invalid date selected.', 'error');
            return;
        }

        const match = taskTime.match(/(\d{1,2}):(\d{2})(?:\s*(AM|PM))?/i);
        if (!match) {
            showStatus('Invalid time format.', 'error');
            return;
        }

        let parsedHours = parseInt(match[1], 10);
        let parsedMins = parseInt(match[2], 10);
        const ampm = match[3] ? match[3].toUpperCase() : null;

        if (ampm === 'PM' && parsedHours < 12) parsedHours += 12;
        if (ampm === 'AM' && parsedHours === 12) parsedHours = 0;

        const targetDateTime = new Date(dateObj);
        targetDateTime.setHours(parsedHours, parsedMins, 0, 0);

        if (targetDateTime <= new Date()) {
            showStatus('Please select a future time.', 'error');
            return;
        }

        const editId = editTaskIdInput.value;
        const taskId = editId ? editId : Date.now().toString();

        const newTask = {
            id: taskId,
            title: title,
            text: taskText,
            targetTime: targetDateTime.getTime(),
            status: "active"
        };

        const executeSave = () => {
            fetchTasks((tasks) => {
                if (editId) {
                    const index = tasks.findIndex(t => t.id === editId);
                    if (index !== -1) tasks[index] = newTask;
                    chrome.alarms.clear("todo-alarm-" + editId);
                } else {
                    tasks.push(newTask);
                }

                saveTasks(tasks, () => {
                    chrome.alarms.create("todo-alarm-" + taskId, { when: newTask.targetTime });
                    showStatus(editId ? 'Reminder updated!' : 'Reminder saved successfully!', 'success');
                    resetForm();
                    document.querySelector('[data-tab="upcoming"]').click();
                });
            });
        };

        if (!userPin) {
            showCustomDialog({
                title: 'Security PIN',
                message: "It looks like you haven't set a security PIN yet. Would you like to create one now to protect your reminders?",
                showCancel: true,
                onConfirm: () => {
                    pendingAction = executeSave;
                    startPinCreationFlow();
                },
                onCancel: () => {
                    executeSave();
                }
            });
        } else {
            executeSave();
        }
    });

    cancelEditBtn.addEventListener('click', () => {
        resetForm();
    });

    function loadHistory() {
        fetchTasks((tasks) => {
            taskListElement.innerHTML = '';
            upcomingListElement.innerHTML = '';

            const activeTasks = tasks.filter(t => t.status === 'active');
            const historyTasks = tasks.filter(t => t.status !== 'active');

            if (activeTasks.length === 0) {
                upcomingListElement.innerHTML = '<li style="justify-content:center;color:#8892b0;background:transparent;border:none;box-shadow:none;">No upcoming tasks.</li>';
            } else {
                activeTasks.sort((a, b) => a.targetTime - b.targetTime).forEach(task => {
                    upcomingListElement.appendChild(createTaskElement(task, 'upcoming'));
                });
            }

            const currentHistoryFilter = document.querySelector('.subtab-btn.active')?.dataset.filter || 'dismissed';
            const filteredHistory = historyTasks.filter(t => t.status === currentHistoryFilter);

            if (filteredHistory.length === 0) {
                taskListElement.innerHTML = `<li style="justify-content:center;color:#8892b0;background:transparent;border:none;box-shadow:none;">No ${currentHistoryFilter} tasks.</li>`;
            } else {
                filteredHistory.sort((a, b) => b.targetTime - a.targetTime).forEach(task => {
                    taskListElement.appendChild(createTaskElement(task, 'history'));
                });
            }
        });
    }

    function createTaskElement(task, listType) {
        const li = document.createElement('li');
        const infoDiv = document.createElement('div');
        infoDiv.className = 'task-info';

        const titleSpan = document.createElement('div');
        titleSpan.className = 'task-text';
        titleSpan.style.color = '#64ffda';
        titleSpan.textContent = task.title || "Reminder";

        const textSpan = document.createElement('div');
        textSpan.className = 'task-text';
        textSpan.textContent = task.text;

        const timeSpan = document.createElement('div');
        timeSpan.className = 'task-time';
        const d = new Date(task.targetTime);
        timeSpan.textContent = d.toLocaleString(undefined, {
            hour12: !is24Hour,
            year: 'numeric', month: 'numeric', day: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });

        if (listType !== 'upcoming') {
            titleSpan.style.textDecoration = 'line-through';
            titleSpan.style.color = '#8892b0';
            textSpan.style.textDecoration = 'line-through';
            textSpan.style.color = '#8892b0';
        }

        infoDiv.appendChild(titleSpan);
        infoDiv.appendChild(textSpan);
        infoDiv.appendChild(timeSpan);
        li.appendChild(infoDiv);

        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'task-actions';

        if (listType === 'upcoming') {
            const editBtn = document.createElement('button');
            editBtn.className = 'action-btn';
            editBtn.textContent = 'Edit';
            editBtn.onclick = () => requirePin(() => editTask(task));
            actionsDiv.appendChild(editBtn);
        }

        const delBtn = document.createElement('button');
        delBtn.className = 'delete-btn';
        delBtn.innerHTML = '&times;';
        delBtn.onclick = () => requirePin(() => task.status === 'deleted' ? hardDeleteTask(task.id) : softDeleteTask(task.id));
        actionsDiv.appendChild(delBtn);

        li.appendChild(actionsDiv);
        return li;
    }

    function editTask(task) {
        taskTitleInput.value = task.title || "";
        document.getElementById('task-text').value = task.text;
        const d = new Date(task.targetTime);
        if (datePicker) datePicker.setDate(d);

        let hh = d.getHours();
        const mm = d.getMinutes().toString().padStart(2, '0');
        let tt = hh >= 12 ? ' PM' : ' AM';
        hh = hh % 12;
        if (hh === 0) hh = 12;
        const timeString = `${hh.toString().padStart(2, '0')}:${mm}${tt}`;
        document.getElementById('task-time').value = timeString;

        try {
            mdtimepicker('#task-time', 'setValue', timeString);
        } catch (e) { }

        editTaskIdInput.value = task.id;
        saveTaskBtn.textContent = 'Update';
        cancelEditBtn.classList.remove('hidden');
        document.querySelector('[data-tab="new-task"]').click();
    }

    function softDeleteTask(taskId) {
        fetchTasks((tasks) => {
            const index = tasks.findIndex(t => t.id === taskId);
            if (index !== -1) {
                tasks[index].status = 'deleted';
                saveTasks(tasks, () => {
                    chrome.alarms.clear("todo-alarm-" + taskId);
                    loadHistory();
                });
            }
        });
    }

    function hardDeleteTask(taskId) {
        fetchTasks((tasks) => {
            const filteredTasks = tasks.filter(t => t.id !== taskId);
            saveTasks(filteredTasks, () => { loadHistory(); });
        });
    }

    const subtabs = document.querySelectorAll('.subtab-btn');
    subtabs.forEach(btn => {
        btn.addEventListener('click', () => {
            subtabs.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            loadHistory();
        });
    });

    // -------------------------------------------------------------
    // SETTINGS & BACKUP
    // -------------------------------------------------------------
    saveSettingsBtn.addEventListener('click', () => {
        let mins = parseInt(snoozeDurationInput.value, 10);
        const snoozeCountInput = document.getElementById('snooze-count');
        let count = parseInt(snoozeCountInput.value, 10);

        chrome.storage.local.set({ snoozeMinutes: mins, snoozeCount: count }, () => {
            settingsStatus.textContent = 'Settings saved!';
            settingsStatus.classList.remove('hidden');
            setTimeout(() => settingsStatus.classList.add('hidden'), 3000);
        });
    });

    clearHistoryBtn.addEventListener('click', () => {
        showCustomDialog({
            title: 'Clear History',
            message: "Are you sure you want to clear your history? Active upcoming tasks will NOT be deleted.",
            showCancel: true,
            onConfirm: () => {
                fetchTasks((tasks) => {
                    const active = tasks.filter(t => t.status === 'active');
                    saveTasks(active, () => loadHistory());
                });
            }
        });
    });

    exportBtn.addEventListener('click', () => {
        fetchTasks((tasks) => {
            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(tasks));
            const dlAnchor = document.createElement('a');
            dlAnchor.setAttribute("href", dataStr);
            dlAnchor.setAttribute("download", "tasks_backup.json");
            dlAnchor.click();
        });
    });

    importBtn.addEventListener('click', () => importFile.click());
    importFile.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const imported = JSON.parse(ev.target.result);
                fetchTasks((existing) => {
                    const merged = [...existing];
                    imported.forEach(i => {
                        if (!merged.find(t => t.id === i.id)) merged.push(i);
                    });
                    saveTasks(merged, () => {
                        showCustomDialog({ title: 'Success', message: "Data imported successfully!" });
                        loadHistory();
                    });
                });
            } catch (err) { 
                showCustomDialog({ title: 'Error', message: "Failed to parse import file." }); 
            }
        };
        reader.readAsText(file);
    });

    // -------------------------------------------------------------
    // PIN PROTECTION LOGIC
    // -------------------------------------------------------------
    function setupPinInputs(groupId) {
        const group = document.getElementById(groupId);
        if (!group) return;
        const inputs = Array.from(group.querySelectorAll('.pin-box'));

        inputs.forEach((input, i) => {
            input.addEventListener('input', () => {
                input.value = input.value.replace(/\D/g, '');
                if (input.value.length === 1 && i < inputs.length - 1) {
                    inputs[i + 1].focus();
                } else if (input.value.length === 1 && i === inputs.length - 1) {
                    if (groupId === 'verify-pin-group') document.getElementById('submit-verify-btn').click();
                    else if (groupId === 'email-code-group') document.getElementById('submit-email-code-btn').click();
                }
            });

            input.addEventListener('keydown', (e) => {
                if (e.key === 'Backspace' && !input.value && i > 0) {
                    inputs[i - 1].focus();
                    inputs[i - 1].value = '';
                }
            });
        });
    }

    setupPinInputs('setup-pin-group');
    setupPinInputs('setup-pin-confirm-group');
    setupPinInputs('verify-pin-group');
    setupPinInputs('email-code-group');

    function getPinValue(groupId) {
        return Array.from(document.getElementById(groupId).querySelectorAll('.pin-box')).map(i => i.value).join('');
    }

    function clearPinInputs(groupId) {
        Array.from(document.getElementById(groupId).querySelectorAll('.pin-box')).forEach(i => i.value = '');
    }

    function requirePin(callback) {
        if (!userPin) callback();
        else {
            pendingAction = callback;
            clearPinInputs('verify-pin-group');
            document.getElementById('verify-pin-error').style.display = 'none';
            document.getElementById('pin-verify-modal').classList.remove('hidden');
            setTimeout(() => document.querySelector('#verify-pin-group .pin-box').focus(), 10);
        }
    }

    // Modal Events
    document.getElementById('cancel-pin-setup').addEventListener('click', () => {
        document.getElementById('pin-setup-modal').classList.add('hidden');
        pendingAction = null;
    });

    document.getElementById('save-pin-btn').addEventListener('click', () => {
        const p1 = getPinValue('setup-pin-group');
        const p2 = getPinValue('setup-pin-confirm-group');
        const err = document.getElementById('setup-pin-error');
        const succ = document.getElementById('setup-pin-success');
        const emailVal = setupPinEmail ? setupPinEmail.value.trim() : null;

        err.style.display = 'none';
        if (p1.length !== 4) { err.textContent = "4 digits required"; err.style.display = 'block'; return; }
        if (p1 !== p2) { err.textContent = "Mismatch"; err.style.display = 'block'; return; }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailVal || !emailRegex.test(emailVal)) {
            err.textContent = "Valid recovery email required";
            err.style.display = 'block';
            return;
        }

        if (pinVerificationAction === 'forgot') {
            saveNewPin(p1, emailVal);
        } else {
            pendingPinSave = { pin: p1, email: emailVal };
            document.getElementById('pin-setup-modal').classList.add('hidden');
            sendVerificationCode(emailVal, 'setup');
        }
    });

    function saveNewPin(p1, emailVal) {
        userPin = p1;
        recoveryEmail = emailVal || null;
        chrome.storage.local.set({ userPin: p1, recoveryEmail: recoveryEmail }, () => {
            const succ = document.getElementById('setup-pin-success');
            if (succ) {
                succ.textContent = "Saved!"; succ.style.display = 'block';
                setTimeout(() => {
                    document.getElementById('pin-setup-modal').classList.add('hidden');
                    succ.style.display = 'none';
                }, 1200);
            } else {
                document.getElementById('pin-setup-modal').classList.add('hidden');
            }
            updatePinButtons();
            showStatus('PIN successfully saved!', 'success');
            if (pendingAction) { pendingAction(); pendingAction = null; }
        });
    }

    document.getElementById('cancel-verify-btn').addEventListener('click', () => {
        document.getElementById('pin-verify-modal').classList.add('hidden');
        pendingAction = null;
    });

    document.getElementById('submit-verify-btn').addEventListener('click', () => {
        if (getPinValue('verify-pin-group') === userPin) {
            document.getElementById('pin-verify-modal').classList.add('hidden');
            if (pendingAction) { pendingAction(); pendingAction = null; }
        } else {
            document.getElementById('verify-pin-error').style.display = 'block';
        }
    });

    // -------------------------------------------------------------
    // PIN FLOW
    // -------------------------------------------------------------
    
    function showPinSetupModal() {
        clearPinInputs('setup-pin-group');
        clearPinInputs('setup-pin-confirm-group');
        document.getElementById('setup-pin-error').style.display = 'none';
        const isReset = pinVerificationAction === 'reset' || pinVerificationAction === 'forgot';
        document.getElementById('pin-setup-title').textContent = isReset ? 'Reset PIN' : 'Setup PIN';
        
        const emailLabel = document.getElementById('recovery-email-label');
        if (emailLabel) emailLabel.textContent = isReset ? 'Recovery Email' : 'Recovery Email (Required)';

        if (setupPinEmail) {
            if (isReset && recoveryEmail) {
                setupPinEmail.value = recoveryEmail;
                setupPinEmail.disabled = true;
                setupPinEmail.style.opacity = '0.7';
            } else {
                setupPinEmail.value = '';
                setupPinEmail.disabled = false;
                setupPinEmail.style.opacity = '1';
            }
        }

        document.getElementById('pin-setup-modal').classList.remove('hidden');
        setTimeout(() => document.querySelector('#setup-pin-group .pin-box').focus(), 10);
    }

    if (createPinBtn) {
        createPinBtn.addEventListener('click', () => {
            pinVerificationAction = 'create';
            showPinSetupModal();
        });
    }

    const changePinBtn = document.getElementById('change-pin-btn');
    if (changePinBtn) {
        changePinBtn.addEventListener('click', () => {
            requirePin(() => {
                pinVerificationAction = 'reset';
                showPinSetupModal();
            });
        });
    }

    if (forgotPinBtn) {
        forgotPinBtn.addEventListener('click', () => {
            if (!recoveryEmail) {
                showCustomDialog({
                    title: 'Forgot PIN',
                    message: "Since no recovery email was provided during setup, we cannot send PIN recovery emails. If you have forgotten your PIN, the only option is to completely reset the app. This will delete all your tasks and clear your PIN.",
                    showCancel: true,
                    onConfirm: () => {
                        chrome.storage.local.remove(['userPin', 'recoveryEmail', 'tasks'], () => {
                            userPin = null;
                            recoveryEmail = null;
                            updatePinButtons();
                            loadHistory();
                            showStatus('App reset successfully. PIN removed.', 'success');
                        });
                    }
                });
            } else {
                showCustomDialog({
                    title: 'Reset PIN',
                    message: "We will send a verification code to " + recoveryEmail + " to reset your PIN. Proceed?",
                    showCancel: true,
                    onConfirm: () => {
                        sendVerificationCode(recoveryEmail, 'forgot');
                    }
                });
            }
        });
    }

    function sendVerificationCode(email, context) {
        otpContext = context;
        generatedCode = Math.floor(100000 + Math.random() * 900000).toString();
        if (verifyingEmailSpan) verifyingEmailSpan.textContent = email;
        if (emailVerificationModal) emailVerificationModal.classList.remove('hidden');
        clearPinInputs('email-code-group');
        if (emailCodeError) emailCodeError.style.display = 'none';

        const pendingOtpState = {
            otpContext: otpContext,
            generatedCode: generatedCode,
            pendingPinSave: pendingPinSave,
            email: email,
            timestamp: Date.now()
        };
        chrome.storage.local.set({ pendingOtpState: pendingOtpState });

        fetch('https://api.emailjs.com/api/v1.0/email/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                service_id: 'service_idpuwec',
                template_id: 'template_bm672v4',
                user_id: '_9I9PKNV4OR_N3EOM',
                template_params: {
                    to_email: email,
                    email: email,
                    recipient_email: email,
                    user_email: email,
                    code: generatedCode,
                    otp: generatedCode,
                    verification_code: generatedCode,
                    pin: generatedCode,
                    message: `Your verification code is: ${generatedCode}`
                }
            })
        }).then(res => {
            if (res.ok) {
                showStatus('Code sent!', 'success');
            } else {
                showCustomDialog({ title: 'Email Failed', message: `Failed to send verification email.` });
            }
        }).catch(err => {
            showCustomDialog({ title: 'Email Failed', message: `Failed to send verification email: ` + err.message });
        });
    }

    if (submitEmailCodeBtn) {
        submitEmailCodeBtn.addEventListener('click', () => {
            if (getPinValue('email-code-group') === generatedCode) {
                if (emailVerificationModal) emailVerificationModal.classList.add('hidden');
                chrome.storage.local.remove('pendingOtpState');
                
                if (otpContext === 'forgot') {
                    pinVerificationAction = 'forgot';
                    showPinSetupModal();
                } else if (otpContext === 'setup' && pendingPinSave) {
                    saveNewPin(pendingPinSave.pin, pendingPinSave.email);
                    pendingPinSave = null;
                }
            } else {
                if (emailCodeError) {
                    emailCodeError.style.display = 'block';
                    emailCodeError.textContent = "Incorrect Code";
                }
            }
        });
    }

    if (cancelEmailVerificationBtn) {
        cancelEmailVerificationBtn.addEventListener('click', () => {
            if (emailVerificationModal) emailVerificationModal.classList.add('hidden');
            chrome.storage.local.remove('pendingOtpState');
            if (otpContext === 'setup') {
                document.getElementById('pin-setup-modal').classList.remove('hidden');
            }
        });
    }

    function startPinCreationFlow() {
        showPinSetupModal();
    }
});
