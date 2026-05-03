document.addEventListener('DOMContentLoaded', async () => {
    // Predefined snooze duration in minutes
    const DEFAULT_SNOOZE_MINUTES = 5;

    const urlParams = new URLSearchParams(window.location.search);
    const taskId = urlParams.get('taskId');
    const missedCount = urlParams.get('missedCount');
    const taskContentElement = document.getElementById('task-content');
    const snoozeBtn = document.getElementById('snooze-btn');
    const dismissBtn = document.getElementById('dismiss-btn');

    let audioCtx = null;
    let audioLoopInterval = null;

    if (!taskId && !missedCount) {
        taskContentElement.textContent = "Error: No Task ID provided.";
        return;
    }

    // Try to center the window relative to the screen
    try {
        const screenWidth = window.screen.availWidth;
        const screenHeight = window.screen.availHeight;
        const width = 450;
        const height = 300;
        const left = Math.round((screenWidth - width) / 2);
        const top = Math.round((screenHeight - height) / 2);

        chrome.windows.getCurrent((win) => {
            chrome.windows.update(win.id, { left: left, top: top, width: width, height: height, state: "normal" });
        });
    } catch (e) {
        console.log("Could not center window automatically:", e);
    }

    // Play Audio
    function startAudio() {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();

        function playBeepPattern() {
            playBeep(audioCtx, 0);
            playBeep(audioCtx, 0.5);
            playBeep(audioCtx, 1.0);
            playBeep(audioCtx, 1.5);
        }

        playBeepPattern();
        // Repeat every 3 seconds until dismissed
        audioLoopInterval = setInterval(playBeepPattern, 3000);
    }

    function stopAudio() {
        if (audioLoopInterval) clearInterval(audioLoopInterval);
        if (audioCtx) audioCtx.close();
    }

    function playBeep(ctx, startTimeOffset) {
        if (ctx.state === 'closed') return;
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(800, ctx.currentTime + startTimeOffset);

        gainNode.gain.setValueAtTime(0.5, ctx.currentTime + startTimeOffset);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + startTimeOffset + 0.3);

        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);

        oscillator.start(ctx.currentTime + startTimeOffset);
        oscillator.stop(ctx.currentTime + startTimeOffset + 0.35);
    }

    if (missedCount) {
        document.querySelector('h2').textContent = "Missed Tasks";
        taskContentElement.textContent = `You missed ${missedCount} reminder(s) while Digital Assistant or Chrome was closed. Check the Missed tab for details.`;

        snoozeBtn.textContent = "View Tasks";
        snoozeBtn.addEventListener('click', () => {
            chrome.windows.create({
                url: "window.html",
                type: "popup",
                width: 480,
                height: 600,
                focused: true
            });
            stopAudio();
            window.close();
        });

        dismissBtn.addEventListener('click', () => {
            stopAudio();
            window.close();
        });

        startAudio();
        return; // Halt normal execution
    }

    // Load Task Content
    chrome.storage.local.get(['snoozeCount'], (config) => {
        const storageAPI = chrome.storage.local;
        const maxSnoozes = config.snoozeCount ? parseInt(config.snoozeCount) : 3;

        storageAPI.get(['tasks'], (result) => {
            let tasks = result.tasks || [];
            let taskIndex = tasks.findIndex(t => t.id == taskId);

            if (taskIndex !== -1) {
                let task = tasks[taskIndex];
                if (task.title) document.querySelector('h2').textContent = task.title;
                taskContentElement.textContent = task.text;

                let currentSnoozes = task.currentSnoozeCount || 0;
                if (currentSnoozes >= maxSnoozes) {
                    snoozeBtn.style.display = 'none';
                    dismissBtn.style.flex = '1';
                }

                startAudio();
            } else {
                taskContentElement.textContent = "Task not found or already dismissed/deleted.";
            }
        });
    });

    snoozeBtn.addEventListener('click', () => {
        stopAudio();
        snoozeBtn.textContent = "Snoozing...";
        snoozeBtn.disabled = true;

        chrome.storage.local.get(['snoozeMinutes'], function (result) {
            let snoozeMinutes = result.snoozeMinutes ? parseInt(result.snoozeMinutes) : DEFAULT_SNOOZE_MINUTES;

            const storageAPI = chrome.storage.local;
            storageAPI.get(['tasks'], function (storage) {
                let tasks = storage.tasks || [];
                let tIndex = tasks.findIndex(t => t.id == taskId);

                if (tIndex !== -1) {
                    tasks[tIndex].currentSnoozeCount = (tasks[tIndex].currentSnoozeCount || 0) + 1;
                    storageAPI.set({ tasks: tasks }, () => {
                        let newTime = Date.now() + (snoozeMinutes * 60000);
                        chrome.alarms.create("todo-alarm-" + taskId, {
                            when: newTime
                        });
                        window.close();
                    });
                } else {
                    window.close();
                }
            });
        });
    });

    dismissBtn.addEventListener('click', () => {
        stopAudio();
        dismissBtn.textContent = "Dismissing...";
        dismissBtn.disabled = true;

        chrome.alarms.clear("todo-alarm-" + taskId);

        chrome.storage.local.get([], (config) => {
            const storageAPI = chrome.storage.local;

            storageAPI.get(['tasks'], function (result) {
                let tasks = result.tasks || [];
                let taskIndex = tasks.findIndex(t => t.id == taskId);

                if (taskIndex !== -1) {
                    tasks[taskIndex].status = "dismissed";
                    storageAPI.set({ tasks: tasks }, () => {
                        window.close();
                    });
                } else {
                    window.close();
                }
            });
        });
    });
});
