import os
import time
import secrets
from functools import wraps

from flask import Flask, render_template, request, jsonify, session, abort
from flask_sqlalchemy import SQLAlchemy
from werkzeug.middleware.proxy_fix import ProxyFix

app = Flask(__name__)
app.secret_key = os.environ.get("FLASK_SECRET_KEY") or secrets.token_hex(32)
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE", "true").lower() == "true",
    SQLALCHEMY_TRACK_MODIFICATIONS=False,
)

database_url = os.environ.get("DATABASE_URL", "sqlite:///gammadda-local.db")
if database_url.startswith("postgres://"):
    database_url = database_url.replace("postgres://", "postgresql+psycopg://", 1)
elif database_url.startswith("postgresql://"):
    database_url = database_url.replace("postgresql://", "postgresql+psycopg://", 1)
app.config["SQLALCHEMY_DATABASE_URI"] = database_url
app.config["SQLALCHEMY_ENGINE_OPTIONS"] = {"pool_pre_ping": True}

# Render is behind a trusted reverse proxy; use its forwarded client IP.
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

db = SQLAlchemy(app)

STAFF_USERNAME = os.environ.get("STAFF_USERNAME", "staff")
STAFF_PASSWORD = os.environ.get("STAFF_PASSWORD", "")
STAFF_SECRET_PATH = os.environ.get("STAFF_SECRET_PATH", "/gammaddavvvipstafff")

RESTAURANT_INFO = {
    "name": "ගම්මැද්ද",
    "english_name": "GAMMADDA",
    "phone": "+94 77 123 4567",
    "address": "නො.xx , නයිවල පාර, වේයන්ගොඩ.",
    "hours": "සෑම දිනකම උදෑසන 8.00 සිට රාත්‍රී 11.00 දක්වා"
}

DEFAULT_MENU = [
    {
        "id": 1,
        "name": "ගම්මැද්ද මැටි වළං බත් වේල",
        "price": "Rs. 950",
        "category": "main",
        "description": "රතු කැකුළු බත් සමඟ ගමේ කුකුළු මස් කරිය, පොළොස් ඇඹුල, පරිප්පු, මැල්ලුම් සහ පපඩම්.",
        "image": "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=600&q=80"
    },
    {
        "id": 2,
        "name": "ගම්මැද්ද ස්පෙෂල් චීස් කොත්තු",
        "price": "Rs. 1,450",
        "category": "kottu",
        "description": "රෝස්ට් කළ කුකුළු මස්, චීස් සෝස් සහ විශේෂ කුළුබඩු මිශ්‍ර කර සැකසූ රසවත් කොත්තුව.",
        "image": "https://images.unsplash.com/photo-1603133872878-684f208fb84b?auto=format&fit=crop&w=600&q=80"
    },
    {
        "id": 3,
        "name": "මාළු ඇඹුල් තියල් විශේෂ පිඟාන",
        "price": "Rs. 880",
        "category": "main",
        "description": "දකුණේ රසට සැකසූ මාළු ඇඹුල් තියල්, කිරි හොදි, පොල් සම්බෝල සහ සුදු/රතු බත්.",
        "image": "https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=600&q=80"
    },
    {
        "id": 4,
        "name": "ගම්මැද්ද මික්ස් ෆ්‍රයිඩ් රයිස්",
        "price": "Rs. 1,600",
        "category": "kottu",
        "description": "ඉස්සන්, දැල්ලන්, කුකුළු මස් සහ බිත්තර සමඟ චිලී පේස්ට් සහ චොප්සි ඇතුළත්ව.",
        "image": "https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=600&q=80"
    },
    {
        "id": 5,
        "name": "නැවුම් දිවුල් කිරි (Woodapple)",
        "price": "Rs. 450",
        "category": "drinks",
        "description": "ස්වභාවික ඉදුණු දිවුල් සහ පොල් කිරි/නැවුම් කිරි යොදා සැකසූ සිසිල් පානය.",
        "image": "https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=600&q=80"
    },
    {
        "id": 6,
        "name": "තැඹිලි & මින්ට් සිසිල් පානය",
        "price": "Rs. 380",
        "category": "drinks",
        "description": "නැවුම් තැඹිලි වතුරට දෙහි යුෂ සහ මින්ට් කොළ එක්කර සැකසූ ප්‍රබෝධමත් පානය.",
        "image": "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80"
    }
]


class MenuItem(db.Model):
    __tablename__ = "menu_items"
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.Text, nullable=False)
    price = db.Column(db.String(80), nullable=False)
    category = db.Column(db.String(80), nullable=False, default="main")
    description = db.Column(db.Text, nullable=False, default="")
    image = db.Column(db.Text, nullable=False, default="")

    def as_dict(self):
        return {
            "id": self.id, "name": self.name, "price": self.price,
            "category": self.category, "description": self.description,
            "image": self.image
        }


class Order(db.Model):
    __tablename__ = "orders"
    order_id = db.Column(db.String(32), primary_key=True)
    customer_name = db.Column(db.Text, nullable=False)
    phone = db.Column(db.String(80), nullable=False)
    address = db.Column(db.Text, nullable=False)
    item_name = db.Column(db.Text, nullable=False)
    item_price = db.Column(db.String(80), nullable=False)
    qty = db.Column(db.Integer, nullable=False, default=1)
    note = db.Column(db.Text, nullable=False, default="නැත")
    status = db.Column(db.String(80), nullable=False, default="Pending")
    created_at = db.Column(db.String(40), nullable=False)

    def as_dict(self):
        return {
            "order_id": self.order_id, "customer_name": self.customer_name,
            "phone": self.phone, "address": self.address, "item_name": self.item_name,
            "item_price": self.item_price, "qty": self.qty, "note": self.note,
            "status": self.status, "created_at": self.created_at
        }


class Booking(db.Model):
    __tablename__ = "bookings"
    booking_id = db.Column(db.String(32), primary_key=True)
    customer_name = db.Column(db.Text, nullable=False)
    phone = db.Column(db.String(80), nullable=False)
    date = db.Column(db.String(80), nullable=False)
    guests = db.Column(db.String(80), nullable=False)
    note = db.Column(db.Text, nullable=False, default="නැත")
    status = db.Column(db.String(80), nullable=False, default="Pending")
    created_at = db.Column(db.String(40), nullable=False)

    def as_dict(self):
        return {
            "booking_id": self.booking_id, "customer_name": self.customer_name,
            "phone": self.phone, "date": self.date, "guests": self.guests,
            "note": self.note, "status": self.status, "created_at": self.created_at
        }


class BlockedIP(db.Model):
    __tablename__ = "blocked_ips"
    ip = db.Column(db.String(80), primary_key=True)


with app.app_context():
    db.create_all()


def get_client_ip():
    return request.remote_addr or "unknown"


def is_ip_blocked():
    return db.session.get(BlockedIP, get_client_ip()) is not None


def block_ip(ip):
    if not db.session.get(BlockedIP, ip):
        db.session.add(BlockedIP(ip=ip))
        db.session.commit()


def staff_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if is_ip_blocked():
            abort(403)
        if not session.get("is_staff"):
            return jsonify({"error": "Unauthorized"}), 401
        return f(*args, **kwargs)
    return decorated


@app.get("/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/")
def home():
    menu = [item.as_dict() for item in MenuItem.query.order_by(MenuItem.id).all()]
    if not menu:
        menu = DEFAULT_MENU
    return render_template("index.html", info=RESTAURANT_INFO, menu=menu)


@app.route("/staff")
@app.route("/admin")
def hidden_common_paths():
    abort(404)


@app.route(STAFF_SECRET_PATH)
def staff_page():
    if is_ip_blocked():
        abort(403)
    return render_template(
        "staff.html", info=RESTAURANT_INFO,
        is_staff=bool(session.get("is_staff"))
    )


@app.route("/api/menu", methods=["GET"])
def get_menu():
    return jsonify({"menu": [item.as_dict() for item in MenuItem.query.order_by(MenuItem.id).all()] or DEFAULT_MENU})


@app.route("/api/orders", methods=["POST"])
def create_order():
    payload = request.get_json(silent=True) or {}
    customer_name = (payload.get("customer_name") or "").strip()
    phone = (payload.get("phone") or "").strip()
    address = (payload.get("address") or "").strip()
    item_name = (payload.get("item_name") or "").strip()
    item_price = str(payload.get("item_price") or "").strip()
    try:
        qty = max(1, int(payload.get("qty") or 1))
    except (TypeError, ValueError):
        return jsonify({"error": "වලංගු Qty අගයක් ඇතුළත් කරන්න."}), 400
    note = (payload.get("note") or "නැත").strip()
    if not all([customer_name, phone, address, item_name]):
        return jsonify({"error": "අවශ්‍ය සියලු තොරතුරු සම්පූර්ණ කරන්න."}), 400

    new_order = Order(
        order_id=f"GM{int(time.time() * 1000) % 100000000:08d}",
        customer_name=customer_name, phone=phone, address=address,
        item_name=item_name, item_price=item_price, qty=qty, note=note,
        status="Pending", created_at=time.strftime("%Y-%m-%d %H:%M:%S")
    )
    db.session.add(new_order)
    db.session.commit()
    return jsonify({"message": "ඕඩරය සාර්ථකව ඇතුළත් කරන ලදී!", "order": new_order.as_dict()}), 201


@app.route("/api/orders/track", methods=["GET"])
def track_order():
    query = (request.args.get("query") or "").strip().lower()
    if not query:
        return jsonify({"error": "Order ID හෝ දුරකථන අංකය ඇතුළත් කරන්න."}), 400
    matches = Order.query.order_by(Order.created_at.desc()).all()
    found = [o.as_dict() for o in matches if o.order_id.lower() == query or o.phone.lower().replace(" ", "") == query.replace(" ", "")]
    if not found:
        return jsonify({"error": "එම Order ID / දුරකථන අංකයට අදාළ ඕඩරයක් හමු නොවීය."}), 404
    return jsonify({"orders": found[:5]})


@app.route("/api/bookings", methods=["POST"])
def create_booking():
    payload = request.get_json(silent=True) or {}
    customer_name = (payload.get("customer_name") or "").strip()
    phone = (payload.get("phone") or "").strip()
    date = (payload.get("date") or "").strip()
    guests = str(payload.get("guests") or "").strip()
    note = (payload.get("note") or "නැත").strip()
    if not all([customer_name, phone, date, guests]):
        return jsonify({"error": "නම, දුරකථන අංකය, දිනය සහ පිරිස අනිවාර්යයි."}), 400
    new_booking = Booking(
        booking_id=f"BK{int(time.time() * 1000) % 100000000:08d}",
        customer_name=customer_name, phone=phone, date=date, guests=guests,
        note=note, status="Pending", created_at=time.strftime("%Y-%m-%d %H:%M:%S")
    )
    db.session.add(new_booking)
    db.session.commit()
    return jsonify({"message": "වෙන්කරවා ගැනීමේ ඉල්ලීම Staff Panel වෙත යවන ලදී!", "booking": new_booking.as_dict()}), 201


@app.route("/api/bookings/track", methods=["GET"])
def track_booking():
    query = (request.args.get("query") or "").strip().lower()
    if not query:
        return jsonify({"error": "Booking ID හෝ දුරකථන අංකය ඇතුළත් කරන්න."}), 400
    matches = Booking.query.order_by(Booking.created_at.desc()).all()
    found = [b.as_dict() for b in matches if b.booking_id.lower() == query or b.phone.lower().replace(" ", "") == query.replace(" ", "")]
    if not found:
        return jsonify({"error": "එම Order ID / දුරකථන අංකයට අදාළ වෙන්කරවා ගැනීමක් හමු නොවීය."}), 404
    return jsonify({"bookings": found[:5]})


@app.route("/api/staff/login", methods=["POST"])
def staff_login():
    if is_ip_blocked():
        return jsonify({"error": "මෙම Network/IP එක Staff Panel වෙතින් Block කර ඇත."}), 403
    payload = request.get_json(silent=True) or {}
    username = (payload.get("username") or "").strip()
    password = (payload.get("password") or "").strip()
    if STAFF_PASSWORD and secrets.compare_digest(username, STAFF_USERNAME) and secrets.compare_digest(password, STAFF_PASSWORD):
        session.clear()
        session["is_staff"] = True
        return jsonify({"logged_in": True})
    # Keep the existing app's failed-login IP-block behavior.
    block_ip(get_client_ip())
    return jsonify({"error": "වැරදි Username/Password ඇතුළත් කළ බැවින් මෙම Network එක Block කරන ලදී."}), 403


@app.route("/api/staff/logout", methods=["POST"])
def staff_logout():
    session.clear()
    return jsonify({"logged_in": False})


@app.route("/api/staff/status", methods=["GET"])
def staff_status():
    if is_ip_blocked():
        return jsonify({"error": "Blocked"}), 403
    return jsonify({"logged_in": bool(session.get("is_staff"))})


@app.route("/api/staff/orders", methods=["GET"])
@staff_required
def staff_get_orders():
    orders = Order.query.order_by(Order.created_at.desc()).all()
    return jsonify({"orders": [o.as_dict() for o in orders]})


@app.route("/api/staff/orders/<order_id>/status", methods=["PUT"])
@staff_required
def staff_update_order_status(order_id):
    payload = request.get_json(silent=True) or {}
    new_status = (payload.get("status") or "").strip()
    allowed_statuses = ["Pending", "Processing", "Out for Delivery", "Completed"]
    if new_status not in allowed_statuses:
        return jsonify({"error": "වලංගු නොවන Status එකක්."}), 400
    order = db.session.get(Order, order_id)
    if not order:
        return jsonify({"error": "ඕඩරය හමු නොවීය."}), 404
    order.status = new_status
    db.session.commit()
    return jsonify({"order": order.as_dict()})


@app.route("/api/staff/bookings", methods=["GET"])
@staff_required
def staff_get_bookings():
    bookings = Booking.query.order_by(Booking.created_at.desc()).all()
    pending_count = sum(1 for b in bookings if b.status == "Pending")
    return jsonify({"bookings": [b.as_dict() for b in bookings], "pending_count": pending_count})


@app.route("/api/staff/bookings/<booking_id>/status", methods=["PUT"])
@staff_required
def staff_update_booking_status(booking_id):
    payload = request.get_json(silent=True) or {}
    new_status = (payload.get("status") or "").strip()
    if new_status not in ["Approved", "Declined"]:
        return jsonify({"error": "වලංගු status එකක් නොවේ (Approved හෝ Declined පමණි)."}), 400
    booking = db.session.get(Booking, booking_id)
    if not booking:
        return jsonify({"error": "වෙන්කරවා ගැනීම හමු නොවීය."}), 404
    booking.status = new_status
    db.session.commit()
    return jsonify({"booking": booking.as_dict()})


@app.route("/api/staff/menu", methods=["POST"])
@staff_required
def staff_add_menu_item():
    payload = request.get_json(silent=True) or {}
    name = (payload.get("name") or "").strip()
    price = str(payload.get("price") or "").strip()
    category = (payload.get("category") or "main").strip()
    description = (payload.get("description") or "").strip()
    image = (payload.get("image") or "").strip()
    if not all([name, price, description, image]):
        return jsonify({"error": "නම, මිල, විස්තරය සහ Photo Link (ImgBB) අනිවාර්යයි."}), 400
    if not price.lower().startswith("rs"):
        price = f"Rs. {price}"
    next_id = (db.session.query(db.func.max(MenuItem.id)).scalar() or 0) + 1
    item = MenuItem(id=next_id, name=name, price=price, category=category, description=description, image=image)
    db.session.add(item)
    db.session.commit()
    return jsonify({"item": item.as_dict()}), 201


@app.route("/api/staff/menu/<int:item_id>", methods=["DELETE"])
@staff_required
def staff_delete_menu_item(item_id):
    item = db.session.get(MenuItem, item_id)
    if not item:
        return jsonify({"error": "අයිටම් එක හමු නොවීය."}), 404
    db.session.delete(item)
    db.session.commit()
    return jsonify({"deleted_id": item_id})


if __name__ == "__main__":
    app.run(debug=False, port=5000)
