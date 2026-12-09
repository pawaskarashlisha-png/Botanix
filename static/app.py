from flask import Flask, render_template, request, jsonify
import sqlite3
from pathlib import Path
from datetime import date, timedelta, datetime

app = Flask(__name__)
DB = Path(__file__).with_name("botanix.db")


def connect():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con


def setup_database():
    with connect() as con:
        con.execute("""
            CREATE TABLE IF NOT EXISTS plants (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                species TEXT DEFAULT ''
            )
        """)
        con.execute("""
            CREATE TABLE IF NOT EXISTS reminders (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plant_id INTEGER NOT NULL,
                task TEXT NOT NULL,
                due_date TEXT NOT NULL,
                interval_days INTEGER DEFAULT 0,
                completed INTEGER DEFAULT 0
            )
        """)


@app.route("/")
def home():
    return render_template("index.html")


@app.get("/api/plants")
def plants():
    with connect() as con:
        rows = con.execute("SELECT * FROM plants ORDER BY id DESC").fetchall()
    return jsonify([dict(row) for row in rows])


@app.post("/api/plants")
def add_plant():
    data = request.get_json() or {}
    name = str(data.get("name", "")).strip()
    species = str(data.get("species", "")).strip()

    if not name:
        return jsonify({"error": "Enter a plant name."}), 400

    with connect() as con:
        cur = con.execute(
            "INSERT INTO plants (name, species) VALUES (?, ?)",
            (name, species)
        )
        plant_id = cur.lastrowid

    return jsonify({"id": plant_id, "name": name, "species": species}), 201


@app.delete("/api/plants/<int:plant_id>")
def remove_plant(plant_id):
    with connect() as con:
        con.execute("DELETE FROM reminders WHERE plant_id = ?", (plant_id,))
        con.execute("DELETE FROM plants WHERE id = ?", (plant_id,))
    return jsonify({"message": "Plant removed."})


@app.get("/api/reminders")
def get_reminders():
    with connect() as con:
        rows = con.execute("""
            SELECT reminders.*, plants.name AS plant_name
            FROM reminders
            JOIN plants ON plants.id = reminders.plant_id
            ORDER BY reminders.due_date
        """).fetchall()
    return jsonify([dict(row) for row in rows])


@app.post("/api/reminders")
def add_reminder():
    data = request.get_json() or {}

    try:
        plant_id = int(data.get("plant_id"))
        interval = int(data.get("interval_days", 0))
        due = datetime.strptime(data.get("due_date", ""), "%Y-%m-%d").date()
    except (ValueError, TypeError):
        return jsonify({"error": "Check the plant, date and interval."}), 400

    task = str(data.get("task", "")).strip()

    if not task or interval < 0:
        return jsonify({"error": "Enter a valid reminder."}), 400

    with connect() as con:
        plant = con.execute(
            "SELECT id FROM plants WHERE id = ?", (plant_id,)
        ).fetchone()

        if not plant:
            return jsonify({"error": "Plant not found."}), 404

        cur = con.execute("""
            INSERT INTO reminders
            (plant_id, task, due_date, interval_days)
            VALUES (?, ?, ?, ?)
        """, (plant_id, task, due.isoformat(), interval))

    return jsonify({"id": cur.lastrowid}), 201


@app.post("/api/reminders/<int:reminder_id>/complete")
def complete_reminder(reminder_id):
    with connect() as con:
        reminder = con.execute(
            "SELECT * FROM reminders WHERE id = ?", (reminder_id,)
        ).fetchone()

        if not reminder:
            return jsonify({"error": "Reminder not found."}), 404

        if reminder["interval_days"] > 0:
            next_date = date.today() + timedelta(
                days=reminder["interval_days"]
            )
            con.execute("""
                UPDATE reminders
                SET due_date = ?, completed = 0
                WHERE id = ?
            """, (next_date.isoformat(), reminder_id))
        else:
            con.execute(
                "UPDATE reminders SET completed = 1 WHERE id = ?",
                (reminder_id,)
            )

    return jsonify({"message": "Updated."})


@app.delete("/api/reminders/<int:reminder_id>")
def remove_reminder(reminder_id):
    with connect() as con:
        con.execute("DELETE FROM reminders WHERE id = ?", (reminder_id,))
    return jsonify({"message": "Deleted."})


if __name__ == "__main__":
    setup_database()
    app.run(debug=True)