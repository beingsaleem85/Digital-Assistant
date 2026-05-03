// background.js

// Predefined snooze duration in minutes
const DEFAULT_SNOOZE_MINUTES = 5;

// Initialization: Check for missed tasks
chrome.runtime.onStartup.addListener(checkMissedTasks);
chrome.runtime.onInstalled.addListener(checkMissedTasks);

function checkMissedTasks() {
    chrome.storage.local.get(['tasks'], (result) => {
            let tasks = result.tasks || [];
            let now = Date.now();
            let missedCount = 0;
            let updated = false;

            tasks.forEach(task => {
                if (task.status === 'active' && task.targetTime < now) {
                    task.status = 'missed';
                    missedCount++;
                    updated = true;
                }
            });

            if (updated) {
                chrome.storage.local.set({ tasks: tasks }, () => {
                    if (missedCount > 0) {
                        chrome.windows.create({
                            url: `custom_popup.html?missedCount=${missedCount}`,
                            type: "popup",
                            width: 450,
                            height: 300,
                            focused: true
                        });
                    }
                });
            }
        });
}



// Ensure alarms trigger the appropriate action
chrome.alarms.onAlarm.addListener(async (alarm) => {
    console.log("Alarm triggered:", alarm.name);

    if (alarm.name.startsWith("todo-alarm-")) {
        const taskId = alarm.name.replace("todo-alarm-", "");

        chrome.storage.local.get(['tasks'], async function (result) {
                let tasks = result.tasks || [];
                let taskIndex = tasks.findIndex(t => t.id == taskId);

                if (taskIndex !== -1) {
                    // Open a custom centered window instead of desktop notification
                    const popupWidth = 450;
                    const popupHeight = 300;

                    chrome.windows.create({
                        url: `custom_popup.html?taskId=${taskId}`,
                        type: "popup",
                        width: popupWidth,
                        height: popupHeight,
                        focused: true
                    });
                }
        });
    }
});
