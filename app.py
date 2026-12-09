
from flask import Flask, request, redirect, url_for, render_template_string
import sqlite3
from pathlib import Path

# --------------------------------------------------
# 1. CREATE FLASK APPLICATION
# --------------------------------------------------

app = Flask(__name__)

# Use a separate, clean database.
# Your original database will not be changed.
DB = Path(__file__).with_name("botanix_clean.db")

# --------------------------------------------------
# 2. DATABASE CONNECTION
# --------------------------------------------------

def connect():
    con = sqlite3.connect(str(DB))
    con.row_factory = sqlite3.Row
    return con

# --------------------------------------------------
# 3. CREATE DATABASE TABLES
# --------------------------------------------------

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
                plant_id INTEGER,
                task TEXT NOT NULL,
                due_date TEXT DEFAULT '',
                interval_days INTEGER DEFAULT 0,
                completed INTEGER DEFAULT 0
            )
        """)

# --------------------------------------------------
# 4. HOME PAGE
# --------------------------------------------------

@app.route("/")
def home():

    with connect() as con:
        plants = con.execute(
            "SELECT * FROM plants ORDER BY id DESC"
        ).fetchall()

        reminders = con.execute("""
            SELECT reminders.*, plants.name AS plant_name
            FROM reminders
            LEFT JOIN plants ON reminders.plant_id = plants.id
            ORDER BY reminders.id DESC
        """).fetchall()

    return render_template_string("""
    <!DOCTYPE html>
    <html>
    <head>
        <title>PlantCare</title>
        <meta name="viewport"
              content="width=device-width, initial-scale=1">

        <style>
            body {
                font-family: Arial, sans-serif;
                background: #f0f7f0;
                margin: 0;
                padding: 20px;
                color: #263b2b;
            }

            .container {
                max-width: 850px;
                margin: auto;
            }

            h1 {
                color: #26734d;
            }

            .card {
                background: white;
                padding: 20px;
                margin-bottom: 20px;
                border-radius: 12px;
                box-shadow: 0 2px 8px #0001;
            }

            input, select, button {
                padding: 10px;
                margin: 5px 0;
                max-width: 100%;
                box-sizing: border-box;
            }

            input, select {
                border: 1px solid #ccc;
                border-radius: 5px;
            }

            button {
                background: #26734d;
                color: white;
                border: none;
                border-radius: 5px;
                cursor: pointer;
            }

            li {
                margin: 12px 0;
            }

            .delete {
                background: #b83232;
            }
        </style>
    </head>

    <body>
    <div class="container">

        <h1>PlantCare</h1>
        <p>Manage your plants and watering reminders.</p>

        <div class="card">
            <h2>Add a Plant</h2>

            <form action="/add_plant" method="POST">
                <input
                    type="text"
                    name="name"
                    placeholder="Plant name"
                    required>

                <input
                    type="text"
                    name="species"
                    placeholder="Plant species">

                <button type="submit">Add Plant</button>
            </form>
        </div>

        <div class="card">
            <h2>My Plants</h2>

            {% if plants %}
                <ul>
                {% for plant in plants %}
                    <li>
                        <strong>{{ plant['name'] }}</strong>

                        {% if plant['species'] %}
                            - {{ plant['species'] }}
                        {% endif %}

                        <form
                            action="/delete_plant/{{ plant['id'] }}"
                            method="POST"
                            style="display:inline">

                            <button class="delete" type="submit">
                                Delete
                            </button>
                        </form>
                    </li>
                {% endfor %}
                </ul>
            {% else %}
                <p>No plants added yet.</p>
            {% endif %}
        </div>

        <div class="card">
            <h2>Add a Reminder</h2>

            <form action="/add_reminder" method="POST">

                <select name="plant_id" required>
                    <option value="">Select a plant</option>

                    {% for plant in plants %}
                        <option value="{{ plant['id'] }}">
                            {{ plant['name'] }}
                        </option>
                    {% endfor %}
                </select>

                <input
                    type="text"
                    name="task"
                    placeholder="Task (e.g. Water plant)"
                    required>

                <input
                    type="date"
                    name="due_date">

                <button type="submit">Add Reminder</button>
            </form>
        </div>

        <div class="card">
            <h2>My Reminders</h2>

            {% if reminders %}
                <ul>
                {% for reminder in reminders %}
                    <li>
                        <strong>{{ reminder['task'] }}</strong>

                        {% if reminder['plant_name'] %}
                            - {{ reminder['plant_name'] }}
                        {% endif %}

                        {% if reminder['due_date'] %}
                            - {{ reminder['due_date'] }}
                        {% endif %}

                        {% if reminder['completed'] %}
                            - Completed
                        {% endif %}

                        <form
                            action="/complete_reminder/{{ reminder['id'] }}"
                            method="POST"
                            style="display:inline">

                            <button type="submit">
                                Complete
                            </button>
                        </form>

                        <form
                            action="/delete_reminder/{{ reminder['id'] }}"
                            method="POST"
                            style="display:inline">

                            <button class="delete" type="submit">
                                Delete
                            </button>
                        </form>
                    </li>
                {% endfor %}
                </ul>
            {% else %}
                <p>No reminders added yet.</p>
            {% endif %}
        </div>

    </div>
    </body>
    </html>
    """, plants=plants, reminders=reminders)

# --------------------------------------------------
# 5. ADD A PLANT
# --------------------------------------------------

@app.route("/add_plant", methods=["POST"])
def add_plant():

    name = request.form.get("name", "").strip()
    species = request.form.get("species", "").strip()

    if name:
        with connect() as con:
            con.execute(
                "INSERT INTO plants (name, species) VALUES (?, ?)",
                (name, species)
            )

    return redirect(url_for("home"))

# --------------------------------------------------
# 6. DELETE A PLANT
# --------------------------------------------------

@app.route("/delete_plant/<int:plant_id>", methods=["POST"])
def delete_plant(plant_id):

    with connect() as con:
        con.execute(
            "DELETE FROM plants WHERE id = ?",
            (plant_id,)
        )

        con.execute(
            "DELETE FROM reminders WHERE plant_id = ?",
            (plant_id,)
        )

    return redirect(url_for("home"))

# --------------------------------------------------
# 7. ADD A REMINDER
# --------------------------------------------------

@app.route("/add_reminder", methods=["POST"])
def add_reminder():

    plant_id = request.form.get("plant_id", "")
    task = request.form.get("task", "").strip()
    due_date = request.form.get("due_date", "")

    if plant_id and task:
        with connect() as con:
            con.execute("""
                INSERT INTO reminders
                (plant_id, task, due_date)
                VALUES (?, ?, ?)
            """, (plant_id, task, due_date))

    return redirect(url_for("home"))

# --------------------------------------------------
# 8. MARK A REMINDER AS COMPLETED
# --------------------------------------------------

@app.route("/complete_reminder/<int:reminder_id>", methods=["POST"])
def complete_reminder(reminder_id):

    with connect() as con:
        con.execute("""
            UPDATE reminders
            SET completed = 1
            WHERE id = ?
        """, (reminder_id,))

    return redirect(url_for("home"))

# --------------------------------------------------
# 9. DELETE A REMINDER
# --------------------------------------------------

@app.route("/delete_reminder/<int:reminder_id>", methods=["POST"])
def delete_reminder(reminder_id):

    with connect() as con:
        con.execute(
            "DELETE FROM reminders WHERE id = ?",
            (reminder_id,)
        )

    return redirect(url_for("home"))

# --------------------------------------------------
# 10. START APPLICATION
# --------------------------------------------------

if __name__ == "__main__":
    setup_database()
    app.run(debug=True)
