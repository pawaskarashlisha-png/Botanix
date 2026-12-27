
import os
import json
import threading
from datetime import date, timedelta
from flask import Flask, render_template, request, jsonify

app = Flask(__name__)

DATA_DIR = os.environ.get(
    "BOTANIX_DATA_DIR",
    os.path.join(app.instance_path, "data")
)

os.makedirs(DATA_DIR, exist_ok=True)

DATA_FILE = os.path.join(DATA_DIR, "botanix.json")
lock = threading.RLock()

def empty_data():
    return {"plants": [], "reminders": [], "next_id": 1}

def load_data():
    with lock:
        if not os.path.exists(DATA_FILE):
            return empty_data()

        try:
            with open(DATA_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)

            if not isinstance(data, dict):
                return empty_data()

            data.setdefault("plants", [])
            data.setdefault("reminders", [])
            data.setdefault("next_id", 1)

            return data

        except (OSError, ValueError):
            app.logger.exception("Unable to read Botanix data")
            return empty_data()

def save_data(data):
    with lock:
        temp = DATA_FILE + ".tmp"

        with open(temp, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=4)

        os.replace(temp, DATA_FILE)

def next_id(data):
    value = int(data.get("next_id", 1))
    data["next_id"] = value + 1
    return value

@app.route("/")
def home():
    return render_template("index.html")

@app.route("/api/plants", methods=["GET", "POST"])
def plants():
    if request.method == "GET":
        return jsonify(load_data()["plants"])

    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    species = str(data.get("species", "")).strip()

    if not name:
        return jsonify({"error": "Please enter a plant name."}), 400

    try:
        watering_days = int(data.get("watering_days", 3))
    except (ValueError, TypeError):
        return jsonify({"error": "Invalid watering interval."}), 400

    if not 1 <= watering_days <= 365:
        return jsonify({"error": "Watering interval must be 1 to 365 days."}), 400

    with lock:
        stored = load_data()

        plant_id = next_id(stored)
        due = (date.today() + timedelta(days=watering_days)).isoformat()

        plant = {
            "id": plant_id,
            "name": name,
            "species": species,
            "watering_days": watering_days
        }

        stored["plants"].append(plant)

        reminder = {
            "id": next_id(stored),
            "plant_id": plant_id,
            "plant_name": name,
            "task": "Watering",
            "due_date": due,
            "repeat_days": watering_days,
            "completed": False
        }

        stored["reminders"].append(reminder)
        save_data(stored)

    return jsonify({
        "message": "Plant saved successfully!",
        "plant": plant
    }), 201

@app.route("/api/plants/<int:plant_id>", methods=["DELETE"])
def delete_plant(plant_id):
    with lock:
        stored = load_data()

        old_count = len(stored["plants"])
        stored["plants"] = [
            p for p in stored["plants"] if int(p["id"]) != plant_id
        ]

        if len(stored["plants"]) == old_count:
            return jsonify({"error": "Plant not found."}), 404

        stored["reminders"] = [
            r for r in stored["reminders"]
            if int(r["plant_id"]) != plant_id
        ]

        save_data(stored)

    return jsonify({"message": "Plant deleted."})

@app.route("/api/reminders", methods=["GET", "POST"])
def reminders():
    if request.method == "GET":
        stored = load_data()
        items = sorted(
            stored["reminders"],
            key=lambda r: r["due_date"]
        )
        return jsonify(items)

    data = request.get_json(silent=True) or {}

    try:
        plant_id = int(data.get("plant_id"))
        repeat_days = int(data.get("repeat_days", 0))
        due = str(data.get("due_date", "")).strip()
        date.fromisoformat(due)
    except (ValueError, TypeError):
        return jsonify({"error": "Please enter valid reminder details."}), 400

    task = str(data.get("task", "")).strip()

    if not task:
        return jsonify({"error": "Please enter a reminder task."}), 400

    if not 0 <= repeat_days <= 365:
        return jsonify({"error": "Repeat days must be between 0 and 365."}), 400

    with lock:
        stored = load_data()

        plant = next(
            (p for p in stored["plants"] if int(p["id"]) == plant_id),
            None
        )

        if not plant:
            return jsonify({"error": "Please select a valid plant."}), 404

        reminder = {
            "id": next_id(stored),
            "plant_id": plant_id,
            "plant_name": plant["name"],
            "task": task,
            "due_date": due,
            "repeat_days": repeat_days,
            "completed": False
        }

        stored["reminders"].append(reminder)
        save_data(stored)

    return jsonify({
        "message": "Reminder saved successfully!",
        "reminder": reminder
    }), 201

@app.route("/api/reminders/<int:reminder_id>/complete", methods=["POST"])
def complete_reminder(reminder_id):
    with lock:
        stored = load_data()

        reminder = next(
            (r for r in stored["reminders"] if int(r["id"]) == reminder_id),
            None
        )

        if not reminder:
            return jsonify({"error": "Reminder not found."}), 404

        repeat = int(reminder.get("repeat_days", 0))

        if repeat > 0:
            current = date.today()
            try:
                old_date = date.fromisoformat(reminder["due_date"])
                if old_date >= current:
                    current = old_date
            except ValueError:
                pass

            reminder["due_date"] = (
                current + timedelta(days=repeat)
            ).isoformat()
            reminder["completed"] = False
        else:
            reminder["completed"] = True

        save_data(stored)

    return jsonify({"message": "Reminder updated successfully."})

@app.route("/api/reminders/<int:reminder_id>", methods=["DELETE"])
def delete_reminder(reminder_id):
    with lock:
        stored = load_data()

        old_count = len(stored["reminders"])
        stored["reminders"] = [
            r for r in stored["reminders"]
            if int(r["id"]) != reminder_id
        ]

        if len(stored["reminders"]) == old_count:
            return jsonify({"error": "Reminder not found."}), 404

        save_data(stored)

    return jsonify({"message": "Reminder deleted."})

@app.route("/api/health")
def health():
    return jsonify({"status": "ok", "app": "Botanix"})

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=False
    )
