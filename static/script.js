```javascript
const plantForm = document.getElementById("plant-form");
const reminderForm = document.getElementById("reminder-form");

const plantList = document.getElementById("plant-list");
const reminderList = document.getElementById("reminder-list");

const plantSelect = document.getElementById("reminder-plant");

const notificationButton =
    document.getElementById("notification-button");

const stopSoundButton =
    document.getElementById("stop-sound-button");

const soundStatus =
    document.getElementById("sound-status");


let plants = [];
let reminders = [];

let audioContext = null;
let soundEnabled = false;
let soundInterval = null;
let activeOscillators = [];


// LOCAL DATE


function getLocalDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return year + "-" + month + "-" + day;
}



let localToday = getLocalDate();


function updateDate() {

    const today = new Date();

    document.getElementById("today-date").textContent =
        today.toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });

    localToday = getLocalDate();
}


updateDate();

document.getElementById("reminder-date").value = localToday;
document.getElementById("reminder-date").min = localToday;


// API FUNCTION

async function api(url, options = {}) {

    const response = await fetch(url, {

        headers: {
            "Content-Type": "application/json"
        },

        ...options

    });

    const data = await response.json();

    if (!response.ok) {

        throw new Error(
            data.error || "Something went wrong."
        );

    }

    return data;
}


// MESSAGE FUNCTION

function showMessage(elementId, message, isError = false) {

    const element = document.getElementById(elementId);

    element.textContent = message;

    element.style.color = isError
        ? "#a33b32"
        : "#526c55";
}


// LOAD PLANTS

async function loadPlants() {

    try {

        plants = await api("/api/plants");

        renderPlants();

        updatePlantSelect();

        updateDashboard();

    } catch (error) {

        showMessage(
            "plant-message",
            error.message,
            true
        );

    }

}


// LOAD REMINDERS

async function loadReminders() {

    try {

        reminders = await api("/api/reminders");

        renderReminders();

        updateDashboard();

        checkNotifications();

    } catch (error) {

        showMessage(
            "reminder-message",
            error.message,
            true
        );

    }

}


// DISPLAY PLANTS

function renderPlants() {

    if (plants.length === 0) {

        plantList.innerHTML =
            '<p class="empty-state">No plants yet. Add your first plant above!</p>';

        return;

    }

    plantList.innerHTML = plants.map(plant => `

        <article class="plant-card"> 

            <div class="plant-symbol">🪴</div>

            <h3>${escapeHTML(plant.name)}</h3>

            <p>
                ${escapeHTML(plant.species || "Your lovely plant")}
            </p>

            <button
                class="delete-button"
                data-delete-plant="${plant.id}"
            >
                Remove plant
            </button>

        </article>

    `).join("");

}


// UPDATE PLANT DROPDOWN

function updatePlantSelect() {

    if (plants.length === 0) {

        plantSelect.innerHTML =
            '<option value="">Add a plant first</option>';

        return;

    }

    plantSelect.innerHTML =

        '<option value="">Select your plant</option>' +

        plants.map(plant => `

            <option value="${plant.id}">
                ${escapeHTML(plant.name)}
            </option>

        `).join("");

}


// DISPLAY REMINDERS

function renderReminders() {

    if (reminders.length === 0) {

        reminderList.innerHTML =
            '<p class="empty-state">No reminders yet. Create your first care reminder!</p>';

        return;

    }

    reminderList.innerHTML = reminders.map(reminder => {

        const isCompleted = Number(reminder.completed) === 1;

        const isDue = reminder.due_date <= localToday;

        const repeatDays = Number(
            reminder.repeat_days ??
            reminder.interval_days ??
            0
        );

        const dateText = new Date(
            reminder.due_date + "T00:00:00"
        ).toLocaleDateString("en-IN", {

            day: "numeric",
            month: "short",
            year: "numeric"

        });


        return `

            <article class="reminder-card">

                <div>

                    <h4>
                        ${escapeHTML(reminder.task)}
                        ·
                        ${escapeHTML(reminder.plant_name)}
                    </h4>

                    <p>Due: ${dateText}</p>

                    <p>
                        ${
                            isCompleted
                                ? "✅ Completed"
                                : isDue
                                    ? "⚠️ Due now or overdue"
                                    : "🌿 Upcoming care"
                        }
                    </p>

                    <p>
                        ${
                            repeatDays > 0
                                ? `Repeats every ${repeatDays} days`
                                : "One-time reminder"
                        }
                    </p>

                </div>


                <div class="reminder-actions">

                    ${
                        !isCompleted
                            ? `
                                <button
                                    class="complete-button"
                                    data-complete="${reminder.id}"
                                >
                                    ${
                                        repeatDays > 0
                                            ? "Mark done & reschedule"
                                            : "Complete"
                                    }
                                </button>
                            `
                            : ""
                    }

                    <button
                        class="delete-button"
                        data-delete-reminder="${reminder.id}"
                    >
                        Delete
                    </button>

                </div>

            </article>

        `;

    }).join("");

}


// DASHBOARD

function updateDashboard() {

    document.getElementById("plant-count").textContent =
        plants.length;

    document.getElementById("reminder-count").textContent =
        reminders.length;

    const due = reminders.filter(reminder => {

        return (
            reminder.due_date <= localToday &&
            Number(reminder.completed) !== 1
        );

    });

    document.getElementById("due-count").textContent =
        due.length;

}


// HTML SECURITY

function escapeHTML(value) {

    return String(value).replace(/[&<>"']/g, character => ({

        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"

    })[character]);

}


// ADD PLANT

plantForm.addEventListener("submit", async event => {

    event.preventDefault();

    const name =
        document.getElementById("plant-name").value.trim();

    const species =
        document.getElementById("plant-species").value.trim();


    if (!name) {

        showMessage(
            "plant-message",
            "Please enter a plant name.",
            true
        );

        return;

    }


    try {

        await api("/api/plants", {

            method: "POST",

            body: JSON.stringify({

                name,
                species

            })

        });


        plantForm.reset();

        showMessage(
            "plant-message",
            "Your plant was added successfully!"
        );

        await loadPlants();

        await loadReminders();

    } catch (error) {

        showMessage(
            "plant-message",
            error.message,
            true
        );

    }

});


// ADD REMINDER

reminderForm.addEventListener("submit", async event => {

    event.preventDefault();


    const plant_id =
        document.getElementById("reminder-plant").value;

    const task =
        document.getElementById("reminder-task").value;

    const due_date =
        document.getElementById("reminder-date").value;

    const repeat_days = Number(
        document.getElementById("reminder-interval").value
    );


    if (!plant_id || !task || !due_date) {

        showMessage(
            "reminder-message",
            "Please complete all reminder fields.",
            true
        );

        return;

    }


    if (
        !Number.isInteger(repeat_days) ||
        repeat_days < 0 ||
        repeat_days > 365
    ) {

        showMessage(
            "reminder-message",
            "Enter a valid repeat interval.",
            true
        );

        return;

    }


    try {

        await api("/api/reminders", {

            method: "POST",

            body: JSON.stringify({

                plant_id,
                task,
                due_date,
                repeat_days

            })

        });


        reminderForm.reset();

        document.getElementById("reminder-date").value =
            localToday;

        document.getElementById("reminder-interval").value = 3;


        showMessage(
            "reminder-message",
            "Your reminder has been saved!"
        );


        await loadReminders();

    } catch (error) {

        showMessage(
            "reminder-message",
            error.message,
            true
        );

    }

});


// DELETE PLANT

plantList.addEventListener("click", async event => {

    const button = event.target.closest("[data-delete-plant]");

    if (!button) return;

    if (!confirm("Remove this plant and its reminders?")) {
        return;
    }


    try {

        await api(
            `/api/plants/${button.dataset.deletePlant}`,
            {
                method: "DELETE"
            }
        );


        await loadPlants();

        await loadReminders();

    } catch (error) {

        alert(error.message);

    }

});


// COMPLETE OR DELETE REMINDER

reminderList.addEventListener("click", async event => {

    const completeButton =
        event.target.closest("[data-complete]");

    const deleteButton =
        event.target.closest("[data-delete-reminder]");


    try {

        if (completeButton) {

            await api(

                `/api/reminders/${completeButton.dataset.complete}/complete`,

                {
                    method: "POST"
                }

            );

            await loadReminders();

        }


        if (deleteButton) {

            if (!confirm("Delete this reminder?")) {
                return;
            }


            await api(

                `/api/reminders/${deleteButton.dataset.deleteReminder}`,

                {
                    method: "DELETE"
                }

            );

            await loadReminders();

        }

    } catch (error) {

        alert(error.message);

    }

});


// ========================================
// SOUND NOTIFICATION SYSTEM
// ========================================


// UNLOCK AUDIO AFTER USER CLICK

async function enableAudio() {

    try {

        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) {

            throw new Error(
                "Your browser does not support audio."
            );

        }


        if (!audioContext) {

            audioContext = new AudioContextClass();

        }


        if (audioContext.state === "suspended") {

            await audioContext.resume();

        }

        soundEnabled = true;

        soundStatus.textContent =
            "🔊 Sound alerts are enabled.";

        return true;

    } catch (error) {

        soundStatus.textContent =
            "Unable to enable sound. Please check your browser settings.";

        return false;

    }

}


// PLAY ONE BEEP

function playBeep() {

    if (!audioContext || !soundEnabled) {
        return;
    }


    const oscillator = audioContext.createOscillator();

    const gain = audioContext.createGain();


    oscillator.type = "sine";

    oscillator.frequency.setValueAtTime(
        880,
        audioContext.currentTime
    );


    gain.gain.setValueAtTime(
        0.0001,
        audioContext.currentTime
    );

    gain.gain.exponentialRampToValueAtTime(
        0.25,
        audioContext.currentTime + 0.05
    );

    gain.gain.exponentialRampToValueAtTime(
        0.0001,
        audioContext.currentTime + 0.5
    );


    oscillator.connect(gain);

    gain.connect(audioContext.destination);


    activeOscillators.push(oscillator);


    oscillator.onended = () => {

        activeOscillators =
            activeOscillators.filter(item => item !== oscillator);

    };


    oscillator.start();

    oscillator.stop(audioContext.currentTime + 0.5);

}


// START REPEATING SOUND

function startAlertSound() {

    if (!soundEnabled || !audioContext) {
        return;
    }

    if (soundInterval) {
        return;
    }


    playBeep();

    soundInterval = setInterval(() => {

        playBeep();

    }, 1800);


    stopSoundButton.disabled = false;

    soundStatus.textContent =
        "🔔 A plant reminder is due! Sound alert is playing.";

}


// STOP SOUND

function stopAlertSound() {

    if (soundInterval) {

        clearInterval(soundInterval);

        soundInterval = null;

    }


    activeOscillators.forEach(oscillator => {

        try {
            oscillator.stop();
        } catch (error) {
            // Oscillator may already have stopped.
        }

    });


    activeOscillators = [];

    stopSoundButton.disabled = true;

    soundStatus.textContent =
        "Sound alert stopped.";

}


stopSoundButton.addEventListener(
    "click",
    stopAlertSound
);


// ENABLE SOUND AND BROWSER NOTIFICATIONS

notificationButton.addEventListener("click", async () => {

    const audioReady = await enableAudio();


    if ("Notification" in window) {

        try {

            if (Notification.permission === "default") {

                await Notification.requestPermission();

            }

        } catch (error) {

            console.error(
                "Notification permission error:",
                error
            );

        }

    }


    if (!audioReady) {
        return;
    }


    notificationButton.textContent =
        "✓ Sound & Notifications Enabled";


    checkNotifications();


    const pendingSound =
        localStorage.getItem("botanix-pending-sound");


    if (pendingSound === "true") {

        startAlertSound();

        localStorage.removeItem("botanix-pending-sound");

    } else {

        soundStatus.textContent =
            "🔊 Sound alerts are ready. You will hear an alert when a reminder is due.";

    }

});


// CHECK DUE REMINDERS

function checkNotifications() {

    localToday = getLocalDate();

    const notified = JSON.parse(

        localStorage.getItem("botanix-notified") || "[]"

    );


    const dueReminders = reminders.filter(reminder => {

        return (

            reminder.due_date <= localToday &&

            Number(reminder.completed) !== 1

        );

    });


    const newReminders = [];


    dueReminders.forEach(reminder => {

        const key =
            `${reminder.id}-${reminder.due_date}`;


        if (notified.includes(key)) {
            return;
        }


        newReminders.push(reminder);


        if (
            "Notification" in window &&
            Notification.permission === "granted"
        ) {

            try {

                const notification = new Notification(
                    "Botanix Plant Care Reminder 🌱",
                    {

                        body:
                            `${reminder.task} your ${reminder.plant_name}!`,

                        icon: "/static/favicon.ico"

                    }
                );


                notification.onclick = () => {

                    window.focus();

                    document.getElementById("reminders").scrollIntoView();

                    notification.close();

                };

            } catch (error) {

                console.error(
                    "Could not display notification:",
                    error
                );

            }

        }


        notified.push(key);

    });


    localStorage.setItem(
        "botanix-notified",
        JSON.stringify(notified)
    );


    if (newReminders.length > 0) {

        if (soundEnabled) {

            startAlertSound();

        } else {

            localStorage.setItem(
                "botanix-pending-sound",
                "true"
            );

            soundStatus.textContent =
                "🔔 A reminder is due! Enable sound to hear the alert.";

        }

    }

}


// PERIODIC REMINDER CHECK

setInterval(async () => {

    updateDate();

    await loadReminders();

}, 60000);


// UPDATE WHEN USER RETURNS TO WEBSITE

document.addEventListener("visibilitychange", async () => {

    if (!document.hidden) {

        updateDate();

        await loadPlants();

        await loadReminders();

    }

});


// START BOTANIX

async function startBotanix() {

    await loadPlants();

    await loadReminders();

    updateDashboard();

}


startBotanix();
```
