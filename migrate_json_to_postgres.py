"""
One-time import of the old data.json into PostgreSQL.

Run from this folder after setting DATABASE_URL to the Render PostgreSQL
EXTERNAL database URL (or a PostgreSQL URL reachable from this computer):

  Windows PowerShell:
    $env:DATABASE_URL="postgresql://..."
    python migrate_json_to_postgres.py

This script is safe to re-run: each table is imported only when it is empty.
Keep data.json private; do not commit it to GitHub.
"""
import json
import os
from pathlib import Path

from app import app, db, MenuItem, Order, Booking

source = Path(__file__).with_name("data.json")
if not source.exists():
    raise SystemExit("data.json not found. Put your original data.json beside this script.")

with source.open("r", encoding="utf-8") as handle:
    data = json.load(handle)

with app.app_context():
    db.create_all()
    try:
        if MenuItem.query.count() == 0:
            for item in data.get("menu", []):
                db.session.add(MenuItem(
                    id=item["id"], name=item["name"], price=str(item["price"]),
                    category=item.get("category", "main"),
                    description=item.get("description", ""),
                    image=item.get("image", "")
                ))
        if Order.query.count() == 0:
            for item in data.get("orders", []):
                db.session.add(Order(
                    order_id=item["order_id"], customer_name=item["customer_name"],
                    phone=item["phone"], address=item["address"],
                    item_name=item["item_name"], item_price=str(item["item_price"]),
                    qty=int(item.get("qty", 1)), note=item.get("note", "නැත"),
                    status=item.get("status", "Pending"),
                    created_at=item.get("created_at", "")
                ))
        if Booking.query.count() == 0:
            for item in data.get("bookings", []):
                db.session.add(Booking(
                    booking_id=item["booking_id"], customer_name=item["customer_name"],
                    phone=item["phone"], date=item["date"],
                    guests=str(item["guests"]), note=item.get("note", "නැත"),
                    status=item.get("status", "Pending"),
                    created_at=item.get("created_at", "")
                ))
        db.session.commit()
    except Exception:
        db.session.rollback()
        raise

    print("Import complete.")
    print(f"Menu items: {MenuItem.query.count()}")
    print(f"Orders: {Order.query.count()}")
    print(f"Bookings: {Booking.query.count()}")
