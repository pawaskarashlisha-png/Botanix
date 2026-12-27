```python
import os
import json
import threading
from datetime import date, timedelta
from flask import Flask, render_template, request, jsonify

app = Flask(__name__)

DATA_FOLDER = os.path.join(app.instance_path, "data")
DATA_FILE = os.path.join(DATA_FOLDER, "botanix.json")

os.makedirs(DATA_FOLDER, exist_ok=True)

lock = threading.RLock()


def load_data():
    with lock:
        if not os.path.exists(DATA_FILE):
            return {
                "plants": [],
                "reminders": [],
                "next_id": 1
            }

        try:
            with open(DATA_FILE, "r", encoding="utf-8") as file:
                data = json.load(file)

            data.setdefault("plants", [])
            data.setdefault("reminders", [])
            data.setdefault("next_id", 1)

            return data

        except (json.JSONDecodeError, OSError):
            app.logger.exception("Could not read Botanix data")

            return {
                "plants": [],
                "reminders": [],
                "next_id": 1
            }


def save_data(data):
    with lock:
        temporary_file = DATA_FILE + ".tmp"

        with open(temporary_file, "w", encoding="utf-8") as file:
            json.dump(data, file, indent=4)

        os.replace(temporary_file, DATA_FILE)


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/api/plants", methods=["GET", "POST"])
def plants():

    if request.method == "GET":
        data = load_data()
        return jsonify(data["plants"])

    data = request.get_json(silent=True) or {}

    name = str(data.get("name", "")).strip()
    species = str(data.get("species", "")).strip()
    image = str(data.get("image", "")).strip()

    try:
        watering_days = int(data.get("watering_days", 3))
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid watering interval"}), 400

    if not name:
        return jsonify({"error": "Please enter a plant name"}), 400

    if not 1 <= watering_days <= 365:
        return jsonify({"error": "Watering interval must be 1 to 365 days"}), 400

    with lock:

        stored = load_data()

        plant_id = stored["next_id"]
        stored["next_id"] += 1

        next_date = (
            date.today() + timedelta(days=watering_days)
        ).isoformat()

        plant = {
            "id": plant_id,
            "name": name,
            "species": species,
            "image": image,
            "watering_days": watering_days,
            "next_watering": next_date
        }

        stored["plants"].append(plant)

        reminder = {
            "id": stored["next_id"],
            "plant_id": plant_id,
            "plant_name": name,
            "task": "Watering",
            "due_date": next_date,
            "repeat_days": watering_days,
            "completed": 0
        }

        stored["next_id"] += 1

        stored["reminders"].append(reminder)

        save_data(stored)

    return jsonify({
        "message": "Plant added successfully",
        "plant": plant
    }), 201


@app.route("/api/plants/<int:plant_id>", methods=["DELETE"])
def delete_plant(plant_id):

    with lock:

        stored = load_data()

        original_count = len(stored["plants"])

        stored["plants"] = [
            p for p in stored["plants"]
            if p["id"] != plant_id
        ]

        if len(stored["plants"]) == original_count:
            return jsonify({"error": "Plant not found"}), 404

        stored["reminders"] = [
            r for r in stored["reminders"]
            if r["plant_id"] != plant_id
        ]

        save_data(stored)

    return jsonify({
        "message": "Plant deleted successfully"
    })


@app.route("/api/reminders", methods=["GET", "POST"])
def reminders():

    if request.method == "GET":

        stored = load_data()

        return jsonify(sorted(
            stored["reminders"],
            key=lambda r: r["due_date"]
        ))

    data = request.get_json(silent=True) or {}

    try:
        plant_id = int(data.get("plant_id"))

        repeat_days = int(
            data.get(
                "repeat_days",
                data.get("interval_days", 0)
            )
        )

    except (TypeError, ValueError):
        return jsonify({"error": "Invalid reminder details"}), 400

    task = str(data.get("task", "")).strip()
    due_date = str(data.get("due_date", "")).strip()

    if not task or not due_date:
        return jsonify({"error": "Fill all required fields"}), 400

    try:
        date.fromisoformat(due_date)
    except ValueError:
        return jsonify({"error": "Invalid date"}), 400

    if not 0 <= repeat_days <= 365:
        return jsonify({"error": "Invalid repeat interval"}), 400

    with lock:

        stored = load_data()

        plant = next(
            (p for p in stored["plants"] if p["id"] == plant_id),
            None
        )

        if not plant:
            return jsonify({"error": "Plant not found"}), 404

        reminder_id = stored["next_id"]
        stored["next_id"] += 1

        reminder = {
            "id": reminder_id,
            "plant_id": plant_id,
            "plant_name": plant["name"],
            "task": task,
            "due_date": due_date,
            "repeat_days": repeat_days,
            "completed": 0
        }

        stored["reminders"].append(reminder)

        save_data(stored)

    return jsonify({
        "message": "Reminder added successfully",
        "reminder": reminder
    }), 201


@app.route("/api/reminders/<int:reminder_id>/complete", methods=["POST"])
def complete_reminder(reminder_id):

    with lock:

        stored = load_data()

        reminder = next(
            (r for r in stored["reminders"] if r["id"] == reminder_id),
            None
        )

        if not reminder:
            return jsonify({"error": "Reminder not found"}), 404

        repeat_days = int(
            reminder.get(
                "repeat_days",
                reminder.get("interval_days", 0)
            )
        )

        if repeat_days > 0:

            next_date = (
                date.today() + timedelta(days=repeat_days)
            ).isoformat()

            reminder["due_date"] = next_date
            reminder["completed"] = 0

        else:

            reminder["completed"] = 1

        save_data(stored)

    return jsonify({
        "message": "Reminder updated successfully"
    })


@app.route("/api/reminders/<int:reminder_id>", methods=["DELETE"])
def delete_reminder(reminder_id):

    with lock:

        stored = load_data()

        original_count = len(stored["reminders"])

        stored["reminders"] = [
            r for r in stored["reminders"]
            if r["id"] != reminder_id
        ]

        if len(stored["reminders"]) == original_count:
            return jsonify({"error": "Reminder not found"}), 404

        save_data(stored)

    return jsonify({
        "message": "Reminder deleted successfully"
    })


if __name__ == "__main__":

    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=False
    )
```
