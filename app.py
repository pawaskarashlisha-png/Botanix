from flask import Flask, render_template, request, jsonify
import sqlite3
from datetime import date, timedelta
import os

app = Flask(__name__)

DATABASE = "botanix.db"


def get_db():
    conn = sqlite3.connect(DATABASE)
    conn.row_factory = sqlite3.Row
    return conn


def setup_database():
    conn = get_db()

    conn.execute("""
        CREATE TABLE IF NOT EXISTS plants (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            image TEXT,
            watering_days INTEGER DEFAULT 3,
            next_watering TEXT
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS reminders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            plant_id INTEGER NOT NULL,
            task TEXT NOT NULL,
            due_date TEXT NOT NULL,
            repeat_days INTEGER DEFAULT 0,
            completed INTEGER DEFAULT 0,
            FOREIGN KEY (plant_id) REFERENCES plants(id)
        )
    """)

    conn.commit()
    conn.close()


# Create database tables when the app starts
setup_database()


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/api/plants", methods=["GET", "POST"])
def plants():
    conn = get_db()

    if request.method == "POST":
        data = request.get_json()

        name = data.get("name", "").strip()
        if not name:
            conn.close()
            return jsonify({"error": "Plant name is required"}), 400

        image = data.get("image", "")
        watering_days = max(1, int(data.get("watering_days", 3)))
        next_date = (date.today() + timedelta(days=watering_days)).isoformat()

        cursor = conn.execute("""
            INSERT INTO plants (name, image, watering_days, next_watering)
            VALUES (?, ?, ?, ?)
        """, (name, image, watering_days, next_date))

        plant_id = cursor.lastrowid

        conn.execute("""
            INSERT INTO reminders (plant_id, task, due_date, repeat_days)
            VALUES (?, ?, ?, ?)
        """, (plant_id, "Watering", next_date, watering_days))

        conn.commit()
        conn.close()

        return jsonify({"message": "Plant added successfully"}), 201

    rows = conn.execute("SELECT * FROM plants ORDER BY id DESC").fetchall()
    result = [dict(row) for row in rows]
    conn.close()

    return jsonify(result)


@app.route("/api/plants/<int:plant_id>", methods=["DELETE"])
def delete_plant(plant_id):
    conn = get_db()

    conn.execute("DELETE FROM reminders WHERE plant_id = ?", (plant_id,))
    conn.execute("DELETE FROM plants WHERE id = ?", (plant_id,))

    conn.commit()
    conn.close()

    return jsonify({"message": "Plant deleted"})


@app.route("/api/reminders", methods=["GET", "POST"])
def reminders():
    conn = get_db()

    if request.method == "POST":
        data = request.get_json()

        plant_id = data.get("plant_id")
        task = data.get("task", "").strip()
        due_date = data.get("due_date")
        repeat_days = max(0, int(data.get("repeat_days", 0)))

        if not plant_id or not task or not due_date:
            conn.close()
            return jsonify({"error": "Please fill all required fields"}), 400

        plant = conn.execute(
            "SELECT id FROM plants WHERE id = ?", (plant_id,)
        ).fetchone()

        if not plant:
            conn.close()
            return jsonify({"error": "Plant not found"}), 404

        conn.execute("""
            INSERT INTO reminders
            (plant_id, task, due_date, repeat_days)
            VALUES (?, ?, ?, ?)
        """, (plant_id, task, due_date, repeat_days))

        conn.commit()
        conn.close()

        return jsonify({"message": "Reminder added"}), 201

    rows = conn.execute("""
        SELECT reminders.*, plants.name AS plant_name
        FROM reminders
        JOIN plants ON reminders.plant_id = plants.id
        ORDER BY reminders.due_date ASC
    """).fetchall()

    result = [dict(row) for row in rows]
    conn.close()

    return jsonify(result)


@app.route("/api/reminders/<int:reminder_id>/complete", methods=["POST"])
def complete_reminder(reminder_id):
    conn = get_db()

    reminder = conn.execute(
        "SELECT * FROM reminders WHERE id = ?", (reminder_id,)
    ).fetchone()

    if not reminder:
        conn.close()
        return jsonify({"error": "Reminder not found"}), 404

    if reminder["repeat_days"] > 0:
        next_date = (
            date.today() + timedelta(days=reminder["repeat_days"])
        ).isoformat()

        conn.execute("""
            UPDATE reminders
            SET due_date = ?, completed = 0
            WHERE id = ?
        """, (next_date, reminder_id))
    else:
        conn.execute("""
            UPDATE reminders SET completed = 1 WHERE id = ?
        """, (reminder_id,))

    conn.commit()
    conn.close()

    return jsonify({"message": "Reminder updated"})


@app.route("/api/reminders/<int:reminder_id>", methods=["DELETE"])
def delete_reminder(reminder_id):
    conn = get_db()

    conn.execute(
        "DELETE FROM reminders WHERE id = ?", (reminder_id,)
    )

    conn.commit()
    conn.close()

    return jsonify({"message": "Reminder deleted"})


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=False
    )
