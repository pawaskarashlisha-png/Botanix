const plantForm = document.getElementById("plant-form");
const reminderForm = document.getElementById("reminder-form");

const plantList = document.getElementById("plant-list");
const reminderList = document.getElementById("reminder-list");

const plantSelect = document.getElementById("reminder-plant");

let plants = [];
let reminders = [];

const today = new Date();
const localToday =
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

document.getElementById("today-date").textContent =
    today.toLocaleDateString("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

document.getElementById("reminder-date").value = localToday;
document.getElementById("reminder-date").min = localToday;


async function api(url, options = {}) {
    const response = await fetch(url, {
        headers: { "Content-Type": "application/json" },
        ...options
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.error || "Something went wrong.");
    }

    return data;
}


function showMessage(elementId, message, isError = false) {
    const element = document.getElementById(elementId);
    element.textContent = message;
    element.style.color = isError ? "#a33b32" : "#526c55";
}


async function loadPlants() {
    try {
        plants = await api("/api/plants");
        renderPlants();
        updatePlantSelect();
        updateDashboard();
    } catch (error) {
        showMessage("plant-message", error.message, true);
    }
}


async function loadReminders() {
    try {
        reminders = await api("/api/reminders");
        renderReminders();
        updateDashboard();
        checkNotifications();
    } catch (error) {
        showMessage("reminder-message", error.message, true);
    }
}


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
            <p>${escapeHTML(plant.species || "Your lovely plant")}</p>
            <button class="delete-button"
                data-delete-plant="${plant.id}">
                Remove plant
            </button>
        </article>
    `).join("");
}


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


function renderReminders() {
    if (reminders.length === 0) {
        reminderList.innerHTML =
            '<p class="empty-state">No reminders yet. Create your first care reminder!</p>';
        return;
    }

    reminderList.innerHTML = reminders.map(reminder => {
        const isDue = reminder.due_date <= localToday;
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
                    <h4>${escapeHTML(reminder.task)} · ${escapeHTML(reminder.plant_name)}</h4>
                    <p>Due: ${dateText}</p>
                    <p>${isDue ? "⚠️ Due now or overdue" : "🌿 Upcoming care"}</p>
                    <p>${reminder.interval_days > 0
                        ? `Repeats every ${reminder.interval_days} days`
                        : "One-time reminder"}</p>
                </div>

                <div class="reminder-actions">
                    <button class="complete-button"
                        data-complete="${reminder.id}">
                        ${reminder.interval_days > 0
                            ? "Mark done & reschedule"
                            : "Complete"}
                    </button>
                    <button class="delete-button"
                        data-delete-reminder="${reminder.id}">
                        Delete
                    </button>
                </div>
            </article>
        `;
    }).join("");
}


function updateDashboard() {
    document.getElementById("plant-count").textContent =
        plants.length;

    document.getElementById("reminder-count").textContent =
        reminders.length;

    const due = reminders.filter(
        reminder => reminder.due_date <= localToday
    );

    document.getElementById("due-count").textContent =
        due.length;
}


function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}


plantForm.addEventListener("submit", async event => {
    event.preventDefault();

    const name = document.getElementById("plant-name").value.trim();
    const species = document.getElementById("plant-species").value.trim();

    if (!name) {
        showMessage("plant-message", "Please enter a plant name.", true);
        return;
    }

    try {
        await api("/api/plants", {
            method: "POST",
            body: JSON.stringify({ name, species })
        });

        plantForm.reset();
        showMessage("plant-message", "Your plant was added successfully!");
        await loadPlants();
    } catch (error) {
        showMessage("plant-message", error.message, true);
    }
});


reminderForm.addEventListener("submit", async event => {
    event.preventDefault();

    const plant_id = document.getElementById("reminder-plant").value;
    const task = document.getElementById("reminder-task").value;
    const due_date = document.getElementById("reminder-date").value;
    const interval_days = Number(
        document.getElementById("reminder-interval").value
    );

    if (!plant_id || !task || !due_date) {
        showMessage("reminder-message", "Please complete all reminder fields.", true);
        return;
    }

    if (interval_days < 0 || !Number.isInteger(interval_days)) {
        showMessage("reminder-message", "Enter a valid repeat interval.", true);
        return;
    }

    try {
        await api("/api/reminders", {
            method: "POST",
            body: JSON.stringify({
                plant_id,
                task,
                due_date,
                interval_days
            })
        });

        reminderForm.reset();
        document.getElementById("reminder-date").value = localToday;
        document.getElementById("reminder-interval").value = 3;

        showMessage("reminder-message", "Your reminder has been saved!");
        await loadReminders();
    } catch (error) {
        showMessage("reminder-message", error.message, true);
    }
});


plantList.addEventListener("click", async event => {
    const button = event.target.closest("[data-delete-plant]");
    if (!button) return;

    if (!confirm("Remove this plant and its reminders?")) return;

    try {
        await api(`/api/plants/${button.dataset.deletePlant}`, {
            method: "DELETE"
        });

        await loadPlants();
        await loadReminders();
    } catch (error) {
        alert(error.message);
    }
});


reminderList.addEventListener("click", async event => {
    const completeButton = event.target.closest("[data-complete]");
    const deleteButton = event.target.closest("[data-delete-reminder]");

    try {
        if (completeButton) {
            await api(
                `/api/reminders/${completeButton.dataset.complete}/complete`,
                { method: "POST" }
            );
            await loadReminders();
        }

        if (deleteButton) {
            if (!confirm("Delete this reminder?")) return;

            await api(
                `/api/reminders/${deleteButton.dataset.deleteReminder}`,
                { method: "DELETE" }
            );
            await loadReminders();
        }
    } catch (error) {
        alert(error.message);
    }
});


document.getElementById("notification-button")
    .addEventListener("click", async () => {
        if (!("Notification" in window)) {
            alert("Your browser does not support notifications.");
            return;
        }

        const permission = await Notification.requestPermission();

        if (permission === "granted") {
            alert("Notifications enabled while Botanix is open.");
            checkNotifications();
        } else {
            alert("Notification permission was not granted.");
        }
    });


function checkNotifications() {
    if (!("Notification" in window) ||
        Notification.permission !== "granted") {
        return;
    }

    const notified = JSON.parse(
        localStorage.getItem("botanix-notified") || "[]"
    );

    reminders.forEach(reminder => {
        if (reminder.due_date > localToday) return;

        const key = `${reminder.id}-${reminder.due_date}`;

        if (notified.includes(key)) return;

        new Notification("Botanix plant care reminder", {
            body: `${reminder.task} your ${reminder.plant_name}!`
        });

        notified.push(key);
    });

    localStorage.setItem(
        "botanix-notified",
        JSON.stringify(notified)
    );
}


async function startBotanix() {
    await loadPlants();
    await loadReminders();
}

startBotanix();
