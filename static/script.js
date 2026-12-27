```javascript
(function () {
    "use strict";

    var plantForm = document.getElementById("plant-form");
    var reminderForm = document.getElementById("reminder-form");
    var plantList = document.getElementById("plant-list");
    var reminderList = document.getElementById("reminder-list");
    var plantSelect = document.getElementById("reminder-plant");

    var plants = [];
    var reminders = [];
    var audioContext = null;
    var soundTimer = null;
    var soundEnabled = false;

    function byId(id) {
        return document.getElementById(id);
    }

    function todayDate() {
        var d = new Date();
        return d.getFullYear() + "-" +
            String(d.getMonth() + 1).padStart(2, "0") + "-" +
            String(d.getDate()).padStart(2, "0");
    }

    function message(id, text, error) {
        var el = byId(id);
        if (!el) return;
        el.textContent = text;
        el.style.color = error ? "#a33b32" : "#526c55";
    }

    function escapeHTML(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[ch];
        });
    }

    async function api(url, options) {
        options = options || {};

        var response = await fetch(url, {
            method: options.method || "GET",
            headers: {
                "Content-Type": "application/json"
            },
            body: options.body
        });

        var text = await response.text();
        var data = {};

        if (text) {
            try {
                data = JSON.parse(text);
            } catch (e) {
                throw new Error("Invalid server response. Check Render logs.");
            }
        }

        if (!response.ok) {
            throw new Error(
                data.error || data.message || "Request failed: " + response.status
            );
        }

        return data;
    }

    function getArray(data, key) {
        if (Array.isArray(data)) return data;
        if (data && Array.isArray(data[key])) return data[key];
        return [];
    }

    function updateDashboard() {
        if (byId("plant-count")) {
            byId("plant-count").textContent = plants.length;
        }

        if (byId("reminder-count")) {
            byId("reminder-count").textContent = reminders.length;
        }

        var due = reminders.filter(function (r) {
            return String(r.due_date || "") <= todayDate();
        });

        if (byId("due-count")) {
            byId("due-count").textContent = due.length;
        }
    }

    function renderPlants() {
        if (!plantList) return;

        if (plants.length === 0) {
            plantList.innerHTML =
                '<p class="empty-state">No plants yet. Add your first plant above!</p>';
            return;
        }

        plantList.innerHTML = plants.map(function (plant) {
            return '<article class="plant-card">' +
                '<div class="plant-symbol">🪴</div>' +
                '<h3>' + escapeHTML(plant.name) + '</h3>' +
                '<p>' + escapeHTML(plant.species || "Your lovely plant") + '</p>' +
                '<button type="button" class="delete-button" data-delete-plant="' +
                escapeHTML(plant.id) + '">Remove plant</button>' +
                '</article>';
        }).join("");
    }

    function updatePlantSelect() {
        if (!plantSelect) return;

        if (plants.length === 0) {
            plantSelect.innerHTML =
                '<option value="">Add a plant first</option>';
            return;
        }

        plantSelect.innerHTML =
            '<option value="">Select your plant</option>' +
            plants.map(function (plant) {
                return '<option value="' + escapeHTML(plant.id) + '">' +
                    escapeHTML(plant.name) + '</option>';
            }).join("");
    }

    function renderReminders() {
        if (!reminderList) return;

        if (reminders.length === 0) {
            reminderList.innerHTML =
                '<p class="empty-state">No reminders yet. Create your first care reminder!</p>';
            return;
        }

        reminderList.innerHTML = reminders.map(function (r) {
            var repeat = Number(
                r.repeat_days != null ? r.repeat_days : r.interval_days || 0
            );

            var date = String(r.due_date || "");
            var dateText = date;

            var parts = date.split("-");
            if (parts.length === 3) {
                dateText = parts[2] + "-" + parts[1] + "-" + parts[0];
            }

            return '<article class="reminder-card">' +
                '<div>' +
                '<h4>' + escapeHTML(r.task) + ' · ' +
                escapeHTML(r.plant_name || "Plant") + '</h4>' +
                '<p>Due: ' + escapeHTML(dateText) + '</p>' +
                '<p>' + (date <= todayDate() ?
                    '⚠️ Due now or overdue' : '🌿 Upcoming care') + '</p>' +
                '<p>' + (repeat > 0 ?
                    'Repeats every ' + repeat + ' days' :
                    'One-time reminder') + '</p>' +
                '</div>' +
                '<div class="reminder-actions">' +
                '<button type="button" class="complete-button" data-complete="' +
                escapeHTML(r.id) + '">' +
                (repeat > 0 ? 'Mark done & reschedule' : 'Complete') +
                '</button>' +
                '<button type="button" class="delete-button" data-delete-reminder="' +
                escapeHTML(r.id) + '">Delete</button>' +
                '</div></article>';
        }).join("");
    }

    async function loadPlants() {
        try {
            plants = getArray(await api("/api/plants"), "plants");
            renderPlants();
            updatePlantSelect();
            updateDashboard();
        } catch (error) {
            message("plant-message", error.message, true);
        }
    }

    async function loadReminders() {
        try {
            reminders = getArray(await api("/api/reminders"), "reminders");
            renderReminders();
            updateDashboard();
            checkDueReminders();
        } catch (error) {
            message("reminder-message", error.message, true);
        }
    }

    function beep() {
        try {
            var AudioCtor = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtor) return;

            if (!audioContext) audioContext = new AudioCtor();

            if (audioContext.state === "suspended") {
                audioContext.resume();
            }

            var oscillator = audioContext.createOscillator();
            var gain = audioContext.createGain();

            oscillator.frequency.value = 880;
            gain.gain.value = 0.12;

            oscillator.connect(gain);
            gain.connect(audioContext.destination);

            oscillator.start();
            oscillator.stop(audioContext.currentTime + 0.35);
        } catch (error) {
            console.warn("Sound could not play:", error);
        }
    }

    function startSound() {
        if (!soundEnabled || soundTimer) return;

        beep();
        soundTimer = setInterval(beep, 1800);

        if (byId("stop-sound-button")) {
            byId("stop-sound-button").disabled = false;
        }

        if (byId("sound-status")) {
            byId("sound-status").textContent = "A reminder is due. Sound is playing.";
        }
    }

    function stopSound() {
        if (soundTimer) {
            clearInterval(soundTimer);
            soundTimer = null;
        }

        if (byId("stop-sound-button")) {
            byId("stop-sound-button").disabled = true;
        }

        if (byId("sound-status")) {
            byId("sound-status").textContent = "Sound stopped.";
        }
    }

    function checkDueReminders() {
        var today = todayDate();

        var due = reminders.filter(function (r) {
            return String(r.due_date || "") <= today;
        });

        if (due.length && soundEnabled) {
            startSound();
        }

        if ("Notification" in window &&
            Notification.permission === "granted") {

            var notified = [];

            try {
                notified = JSON.parse(
                    localStorage.getItem("botanix-notified") || "[]"
                );
            } catch (e) {
                notified = [];
            }

            due.forEach(function (r) {
                var key = String(r.id) + "-" + String(r.due_date);

                if (notified.indexOf(key) === -1) {
                    new Notification("Botanix plant care reminder", {
                        body: (r.task || "Care") +
                            " for " + (r.plant_name || "your plant")
                    });

                    notified.push(key);
                }
            });

            localStorage.setItem(
                "botanix-notified",
                JSON.stringify(notified)
            );
        }
    }

    if (byId("today-date")) {
        byId("today-date").textContent =
            new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            });
    }

    if (byId("reminder-date")) {
        byId("reminder-date").value = todayDate();
        byId("reminder-date").min = todayDate();
    }

    if (plantForm) {
        plantForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            var name = byId("plant-name").value.trim();
            var species = byId("plant-species").value.trim();

            if (!name) {
                message("plant-message", "Please enter a plant name.", true);
                return;
            }

            var button = plantForm.querySelector('[type="submit"]');
            if (button) button.disabled = true;

            try {
                await api("/api/plants", {
                    method: "POST",
                    body: JSON.stringify({
                        name: name,
                        species: species
                    })
                });

                plantForm.reset();
                message("plant-message", "Your plant was saved successfully!", false);
                await loadPlants();

            } catch (error) {
                message("plant-message", error.message, true);
            } finally {
                if (button) button.disabled = false;
            }
        });
    }

    if (reminderForm) {
        reminderForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            var plantId = byId("reminder-plant").value;
            var task = byId("reminder-task").value.trim();
            var dueDate = byId("reminder-date").value;
            var repeatDays = Number(byId("reminder-interval").value);

            if (!plantId || !task || !dueDate) {
                message("reminder-message",
                    "Choose a plant, enter a task and select a date.", true);
                return;
            }

            if (!Number.isInteger(repeatDays) || repeatDays < 0) {
                message("reminder-message",
                    "Enter zero or a positive whole number for repeat days.", true);
                return;
            }

            var button = reminderForm.querySelector('[type="submit"]');
            if (button) button.disabled = true;

            try {
                await api("/api/reminders", {
                    method: "POST",
                    body: JSON.stringify({
                        plant_id: plantId,
                        task: task,
                        due_date: dueDate,
                        repeat_days: repeatDays,
                        interval_days: repeatDays
                    })
                });

                reminderForm.reset();

                byId("reminder-date").value = todayDate();
                byId("reminder-interval").value = "3";

                message("reminder-message",
                    "Your reminder was saved successfully!", false);

                await loadReminders();

            } catch (error) {
                message("reminder-message", error.message, true);
            } finally {
                if (button) button.disabled = false;
            }
        });
    }

    if (plantList) {
        plantList.addEventListener("click", async function (event) {
            var button = event.target.closest("[data-delete-plant]");
            if (!button) return;

            if (!confirm("Remove this plant and its reminders?")) return;

            try {
                await api("/api/plants/" +
                    encodeURIComponent(button.dataset.deletePlant), {
                    method: "DELETE"
                });

                await loadPlants();
                await loadReminders();

            } catch (error) {
                alert(error.message);
            }
        });
    }

    if (reminderList) {
        reminderList.addEventListener("click", async function (event) {
            var completeButton = event.target.closest("[data-complete]");
            var deleteButton = event.target.closest("[data-delete-reminder]");

            try {
                if (completeButton) {
                    await api("/api/reminders/" +
                        encodeURIComponent(completeButton.dataset.complete) +
                        "/complete", {
                        method: "POST"
                    });

                    await loadReminders();
                }

                if (deleteButton) {
                    if (!confirm("Delete this reminder?")) return;

                    await api("/api/reminders/" +
                        encodeURIComponent(deleteButton.dataset.deleteReminder), {
                        method: "DELETE"
                    });

                    await loadReminders();
                }

            } catch (error) {
                alert(error.message);
            }
        });
    }

    if (byId("notification-button")) {
        byId("notification-button").addEventListener("click", async function () {
            soundEnabled = true;

            try {
                var AudioCtor = window.AudioContext || window.webkitAudioContext;
                if (AudioCtor && !audioContext) {
                    audioContext = new AudioCtor();
                }

                if (audioContext && audioContext.state === "suspended") {
                    await audioContext.resume();
                }
            } catch (e) {}

            if ("Notification" in window &&
                Notification.permission === "default") {
                try {
                    await Notification.requestPermission();
                } catch (e) {}
            }

            message("reminder-message",
                "Sound alerts enabled while this website is open.", false);

            checkDueReminders();
        });
    }

    if (byId("stop-sound-button")) {
        byId("stop-sound-button").addEventListener("click", stopSound);
    }

    window.addEventListener("beforeunload", stopSound);

    loadPlants().then(loadReminders);

    setInterval(function () {
        loadPlants();
        loadReminders();
    }, 60000);

})();
```
