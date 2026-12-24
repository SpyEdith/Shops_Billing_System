import os
from uuid import uuid4

from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from sqlalchemy.orm import Session
from sqlalchemy import func, cast, Date
from datetime import date

from db import SessionLocal

from models.product import Product
from models.sale import Sale
from models.sale_item import SaleItem
from models.user import User
from models.customer import Customer

from schemas.product import ProductCreate
from schemas.sale import SaleCreate
from schemas.customer import CustomerCreate
from schemas.user import UserCreate
from schemas.login import LoginRequest

from auth.utils import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user
)


# =========================================================
# AUTHENTICATION
# =========================================================

security = HTTPBearer()


def global_auth(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(
        HTTPBearer(auto_error=False)
    )
):
    public_paths = {
        "/",
        "/docs",
        "/openapi.json",
        "/redoc",
        "/register",
        "/login"
    }

    if request.url.path in public_paths:
        return None

    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authorization token required"
        )

    try:
        return get_current_user(credentials.credentials)

    except ValueError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )


app = FastAPI(
    dependencies=[Depends(global_auth)]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8081",
        "http://127.0.0.1:8081",
        "https://shopsbillingsystem.vercel.app",
        "https://shopsbillingsystem-spyediths-projects.vercel.app",
        "https://shopsbillingsystem-git-main-spyediths-projects.vercel.app",
    ],
    allow_origin_regex=(
        r"https?://(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}"
        r"|192\.168\.\d{1,3}\.\d{1,3}"
        r"|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?"
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

STATE_CODES = {
    "JAMMU AND KASHMIR": "01",
    "HIMACHAL PRADESH": "02",
    "PUNJAB": "03",
    "CHANDIGARH": "04",
    "UTTARAKHAND": "05",
    "HARYANA": "06",
    "DELHI": "07",
    "RAJASTHAN": "08",
    "UTTAR PRADESH": "09",
    "BIHAR": "10",
    "SIKKIM": "11",
    "ARUNACHAL PRADESH": "12",
    "NAGALAND": "13",
    "MANIPUR": "14",
    "MIZORAM": "15",
    "TRIPURA": "16",
    "MEGHALAYA": "17",
    "ASSAM": "18",
    "WEST BENGAL": "19",
    "JHARKHAND": "20",
    "ODISHA": "21",
    "CHHATTISGARH": "22",
    "MADHYA PRADESH": "23",
    "GUJARAT": "24",
    "DAMAN AND DIU": "25",
    "DADRA AND NAGAR HAVELI": "26",
    "MAHARASHTRA": "27",
    "ANDHRA PRADESH": "37",
    "KARNATAKA": "29",
    "GOA": "30",
    "LAKSHADWEEP": "31",
    "KERALA": "32",
    "TAMIL NADU": "33",
    "PUDUCHERRY": "34",
    "ANDAMAN AND NICOBAR ISLANDS": "35",
    "TELANGANA": "36",
    "LADAKH": "38",
}


def get_shop_profile():
    gstin = os.getenv("SHOP_GSTIN", "").strip().upper()
    state = os.getenv("SHOP_STATE", "").strip()
    state_code = os.getenv("SHOP_STATE_CODE", "").strip()
    if not state_code and len(gstin) >= 2 and gstin[:2].isdigit():
        state_code = gstin[:2]
    if not state_code:
        state_code = STATE_CODES.get(state.upper(), "")
    if len(state_code) != 2 or not state_code.isdigit():
        state_code = ""

    return {
        "name": os.getenv("SHOP_NAME", "").strip(),
        "gstin": gstin,
        "address": os.getenv("SHOP_ADDRESS", "").strip(),
        "phone": os.getenv("SHOP_PHONE", "").strip(),
        "email": os.getenv("SHOP_EMAIL", "").strip(),
        "state": state,
        "state_code": state_code,
    }


def get_customer_state_code(customer):
    if not customer:
        return ""
    if isinstance(customer, dict):
        value = customer.get
    else:
        value = lambda key: getattr(customer, key, None)
    code = (value("state_code") or "").strip()
    if len(code) == 2 and code.isdigit():
        return code
    gstin = (value("gstin") or "").strip()
    if len(gstin) >= 2 and gstin[:2].isdigit():
        return gstin[:2]
    state = (value("state") or "").strip().upper()
    return STATE_CODES.get(state, "")


def resolve_customer_state_code(state_code, gstin, state):
    provided_code = (state_code or "").strip()
    gstin = (gstin or "").strip().upper()
    gstin_code = gstin[:2] if len(gstin) >= 2 and gstin[:2].isdigit() else ""

    if provided_code and (len(provided_code) != 2 or not provided_code.isdigit()):
        raise HTTPException(
            status_code=400,
            detail="State code must contain exactly two digits",
        )
    if provided_code and gstin_code and provided_code != gstin_code:
        raise HTTPException(
            status_code=400,
            detail="State code must match the first two digits of the GSTIN",
        )
    if gstin_code:
        return gstin_code
    if provided_code:
        return provided_code

    normalized_state = (state or "").strip().upper()
    return STATE_CODES.get(normalized_state)


def serialize_sale_item(
    item: SaleItem,
    current_name: str | None = None,
) -> dict:
    result = {
        "sale_item_id": item.sale_item_id,
        "sale_id": item.sale_id,
        "product_id": item.product_id,
        "product_name": item.product_name or current_name or f"Product #{item.product_id}",
        "quantity": item.quantity,
        "price": float(item.price or 0),
        "subtotal": float(item.subtotal or 0),
        "hsn_code": item.hsn_code,
        "batch_no": item.batch_no,
        "mfg_date": item.mfg_date,
        "expiry_date": item.expiry_date,
        "mrp": float(item.mrp or 0) if item.mrp is not None else float(item.price or 0),
        "discount_percent": float(item.discount_percent or 0),
        "discount_amount": float(item.discount_amount or 0),
        "gst_rate": float(item.gst_rate or 0),
        "taxable_value": float(item.taxable_value or item.subtotal or 0),
        "cgst_amount": float(item.cgst_amount or 0),
        "sgst_amount": float(item.sgst_amount or 0),
        "igst_amount": float(item.igst_amount or 0),
        "tax_amount": float(item.tax_amount or 0),
        "line_total": float(item.line_total or item.subtotal or 0),
        "tax_type": (
            "CGST + SGST" if item.cgst_amount or item.sgst_amount
            else "IGST" if item.igst_amount
            else "GST"
        ),
    }
    result["cost_price"] = float(item.cost_price or 0)
    return result


def serialize_product(product: Product) -> dict:
    result = {
        "product_id": product.product_id,
        "product_name": product.product_name,
        "price": float(product.price or 0),
        "cost_price": float(product.cost_price or 0),
        "stock": product.stock,
        "low_stock_threshold": product.low_stock_threshold,
        "hsn_code": product.hsn_code,
        "batch_no": product.batch_no,
        "mfg_date": product.mfg_date,
        "expiry_date": product.expiry_date,
        "mrp": float(product.mrp) if product.mrp is not None else None,
        "gst_rate": float(product.gst_rate or 0),
        "discount_percent": float(product.discount_percent or 0),
        "created_at": product.created_at,
    }
    return result


def serialize_sale_customer(sale, customer):
    if not customer and not sale.customer_name_snapshot:
        return None

    snapshot_gstin = sale.customer_gstin_snapshot or (
        customer.gstin if customer else None
    )
    snapshot_state = sale.customer_state_snapshot or (
        customer.state if customer else None
    )
    if snapshot_gstin and len(snapshot_gstin) >= 2 and snapshot_gstin[:2].isdigit():
        snapshot_state_code = snapshot_gstin[:2]
    elif customer and customer.state == snapshot_state:
        snapshot_state_code = get_customer_state_code(customer)
    else:
        snapshot_state_code = ""
    customer_data = {
        "customer_id": sale.customer_id,
        "customer_name": sale.customer_name_snapshot or (
            customer.customer_name if customer else "Walk-in Customer"
        ),
        "phone": sale.customer_phone_snapshot or (
            customer.phone if customer else None
        ),
        "address": sale.customer_address_snapshot or (
            customer.address if customer else None
        ),
        "email": customer.email if customer else None,
        "gstin": snapshot_gstin,
        "state": snapshot_state,
        "state_code": snapshot_state_code,
    }
    return customer_data


# =========================================================
# DATABASE
# =========================================================

def get_db():
    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


def get_current_user_record(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
) -> User:
    try:
        username = get_current_user(credentials.credentials)
    except ValueError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    user = db.query(User).filter(User.username == username).first()
    if not user or not user.is_active:
        raise HTTPException(
            status_code=401,
            detail="User account is inactive or no longer exists"
        )
    return user


# =========================================================
# ADMIN AUTHENTICATION
# =========================================================

def get_current_admin(
    user: User = Depends(get_current_user_record)
) -> User:
    if user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Admin access required"
        )

    return user


# =========================================================
# HOME
# =========================================================

@app.get("/")
def home():
    return {
        "message": "Shop Billing System API is running!"
    }


# =========================================================
# REGISTER
# =========================================================

@app.post("/register")
def register_user(
    user: UserCreate,
    db: Session = Depends(get_db)
):
    existing_user = db.query(User).filter(
        User.username == user.username
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Username already exists"
        )

    new_user = User(
        username=user.username,
        password_hash=hash_password(user.password),
        role="staff"
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {
        "message": "User registered successfully",
        "user_id": new_user.user_id,
        "username": new_user.username,
        "role": new_user.role
    }


# =========================================================
# LOGIN
# =========================================================

@app.post("/login")
def login_user(
    login: LoginRequest,
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.username == login.username
    ).first()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password"
        )

    if not verify_password(
        login.password,
        user.password_hash
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid username or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="User account is inactive"
        )

    access_token = create_access_token(
        user.username,
        user.role
    )

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "role": user.role
    }


@app.get("/users")
def get_users(
    admin=Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    users = db.query(User).order_by(User.user_id).all()

    return [
        {
            "user_id": user.user_id,
            "username": user.username,
            "role": user.role,
            "is_active": user.is_active,
            "created_at": user.created_at
        }
        for user in users
    ]


@app.put("/users/{user_id}/deactivate")
def deactivate_user(
    user_id: int,
    admin=Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.user_id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    if user.user_id == admin.user_id:
        raise HTTPException(
            status_code=400,
            detail="Admin cannot deactivate their own account"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=400,
            detail="User is already inactive"
        )

    user.is_active = False

    db.commit()
    db.refresh(user)

    return {
        "message": "User deactivated successfully",
        "user_id": user.user_id,
        "username": user.username,
        "is_active": user.is_active
    }


@app.put("/users/{user_id}/reactivate")
def reactivate_user(
    user_id: int,
    admin=Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.user_id == user_id
    ).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    if user.is_active:
        raise HTTPException(
            status_code=400,
            detail="User is already active"
        )

    user.is_active = True

    db.commit()
    db.refresh(user)

    return {
        "message": "User reactivated successfully",
        "user_id": user.user_id,
        "username": user.username,
        "is_active": user.is_active
    }


# =========================================================
# PRODUCTS
# =========================================================

# -------------------------
# GET PRODUCTS
# -------------------------

@app.get("/products")
def get_products(
    skip: int = 0,
    limit: int = 10,
    db: Session = Depends(get_db)
):
    products = db.query(Product).offset(
        skip
    ).limit(
        limit
    ).all()

    return [serialize_product(product) for product in products]


# -------------------------
# CREATE PRODUCT
# ADMIN ONLY
# -------------------------

@app.post("/products")
def create_product(
    product: ProductCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    if product.cost_price > product.price:
        raise HTTPException(
            status_code=400,
            detail="Cost price cannot be greater than selling price"
        )

    new_product = Product(
        product_name=product.product_name,
        price=product.price,
        cost_price=product.cost_price,
        stock=product.stock,
        low_stock_threshold=product.low_stock_threshold,
        hsn_code=product.hsn_code,
        batch_no=product.batch_no,
        mfg_date=product.mfg_date,
        expiry_date=product.expiry_date,
        mrp=product.mrp,
        gst_rate=product.gst_rate,
        discount_percent=product.discount_percent
    )

    db.add(new_product)
    db.commit()
    db.refresh(new_product)

    return new_product


# -------------------------
# SEARCH PRODUCTS
# -------------------------

@app.get("/products/search")
def search_products(
    name: str,
    db: Session = Depends(get_db)
):
    products = db.query(Product).filter(
        Product.product_name.ilike(f"%{name}%")
    ).all()

    return [serialize_product(product) for product in products]


# -------------------------
# LOW STOCK
# -------------------------

@app.get("/products/low-stock")
def get_low_stock_products(
    db: Session = Depends(get_db)
):
    products = db.query(Product).filter(
        Product.stock <= Product.low_stock_threshold
    ).order_by(
        Product.stock.asc()
    ).all()

    return [serialize_product(product) for product in products]


# -------------------------
# GET SINGLE PRODUCT
# -------------------------

@app.get("/products/{product_id}")
def get_product(
    product_id: int,
    db: Session = Depends(get_db)
):
    product = db.query(Product).filter(
        Product.product_id == product_id
    ).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    return serialize_product(product)


# -------------------------
# UPDATE PRODUCT
# ADMIN ONLY
# -------------------------

@app.put("/products/{product_id}")
def update_product(
    product_id: int,
    product: ProductCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    if product.cost_price > product.price:
        raise HTTPException(
            status_code=400,
            detail="Cost price cannot be greater than selling price"
        )

    existing_product = db.query(Product).filter(
        Product.product_id == product_id
    ).first()

    if not existing_product:
        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    existing_product.product_name = product.product_name
    existing_product.price = product.price
    existing_product.cost_price = product.cost_price
    existing_product.stock = product.stock
    existing_product.low_stock_threshold = product.low_stock_threshold
    existing_product.hsn_code = product.hsn_code
    existing_product.batch_no = product.batch_no
    existing_product.mfg_date = product.mfg_date
    existing_product.expiry_date = product.expiry_date
    existing_product.mrp = product.mrp
    existing_product.gst_rate = product.gst_rate
    existing_product.discount_percent = product.discount_percent

    db.commit()
    db.refresh(existing_product)

    return existing_product


# -------------------------
# DELETE PRODUCT
# ADMIN ONLY
# -------------------------

@app.delete("/products/{product_id}")
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    product = db.query(Product).filter(
        Product.product_id == product_id
    ).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    sold_before = db.query(SaleItem).filter(
        SaleItem.product_id == product_id
    ).count()

    if sold_before > 0:
        raise HTTPException(
            status_code=400,
            detail="Product cannot be deleted because it exists in sales history"
        )

    db.delete(product)
    db.commit()

    return {
        "message": "Product deleted successfully"
    }


# -------------------------
# INCREASE STOCK
# ADMIN ONLY
# -------------------------

@app.put("/products/{product_id}/stock/increase")
def increase_stock(
    product_id: int,
    quantity: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    product = db.query(Product).filter(Product.product_id == product_id).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    if quantity <= 0:
        raise HTTPException(
            status_code=400,
            detail="Quantity must be greater than 0"
        )

    product.stock += quantity

    db.commit()
    db.refresh(product)

    return {
        "message": "Stock increased successfully",
        "product_id": product.product_id,
        "added_quantity": quantity,
        "new_stock": product.stock
    }


# -------------------------
# UPDATE STOCK
# ADMIN ONLY
# -------------------------

@app.put("/products/{product_id}/stock")
def update_stock(
    product_id: int,
    stock: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    product = db.query(Product).filter(Product.product_id == product_id).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    if stock < 0:
        raise HTTPException(
            status_code=400,
            detail="Stock cannot be negative"
        )

    product.stock = stock

    db.commit()
    db.refresh(product)

    return {
        "message": "Stock updated successfully",
        "product_id": product.product_id,
        "stock": product.stock
    }


# -------------------------
# DECREASE STOCK
# ADMIN ONLY
# -------------------------

@app.put("/products/{product_id}/stock/decrease")
def decrease_stock(
    product_id: int,
    quantity: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    product = db.query(Product).filter(Product.product_id == product_id).first()

    if not product:
        raise HTTPException(
            status_code=404,
            detail="Product not found"
        )

    if quantity <= 0:
        raise HTTPException(
            status_code=400,
            detail="Quantity must be greater than 0"
        )

    if product.stock < quantity:
        raise HTTPException(
            status_code=400,
            detail="Not enough stock available"
        )

    product.stock -= quantity

    db.commit()
    db.refresh(product)

    return {
        "message": "Stock decreased successfully",
        "product_id": product.product_id,
        "remaining_stock": product.stock
    }


# =========================================================
# SALES
# =========================================================

# -------------------------
# CREATE SALE
# STAFF + ADMIN
# -------------------------

@app.post("/sales")
def create_sale(
    sale: SaleCreate,
    db: Session = Depends(get_db)
):
    customer = None
    if sale.customer_id:
        customer = db.query(Customer).filter(
            Customer.customer_id == sale.customer_id
        ).first()

        if not customer:
            raise HTTPException(
                status_code=404,
                detail="Customer not found"
            )

    product_ids = [
        item.product_id
        for item in sale.items
    ]

    if len(product_ids) != len(set(product_ids)):
        raise HTTPException(
            status_code=400,
            detail="A product cannot appear more than once in a sale"
        )

    locked_products = {
        product.product_id: product
        for product in db.query(Product).filter(
            Product.product_id.in_(product_ids)
        ).order_by(
            Product.product_id
        ).all()
    }

    total_amount = 0
    sale_items_data = []
    shop_profile = get_shop_profile()
    shop_state_code = shop_profile["state_code"]
    customer_state_code = (
        get_customer_state_code(customer) if customer else shop_state_code
    )
    can_split_tax = bool(shop_state_code and customer_state_code)
    is_intra_state = can_split_tax and shop_state_code == customer_state_code

    for item in sale.items:

        product = locked_products.get(item.product_id)

        if not product:
            raise HTTPException(
                status_code=404,
                detail=f"Product {item.product_id} not found"
            )

        if product.stock < item.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Not enough stock for {product.product_name}"
            )

        gross_value = round(float(product.price) * item.quantity, 2)
        discount_percent = float(product.discount_percent or 0)
        gst_rate = float(product.gst_rate or 0)
        discount_value = round(gross_value * discount_percent / 100, 2)
        taxable_value = round(gross_value - discount_value, 2)
        tax_amount = round(taxable_value * gst_rate / 100, 2)
        cgst_amount = round(tax_amount / 2, 2) if is_intra_state else 0
        sgst_amount = round(tax_amount - cgst_amount, 2) if is_intra_state else 0
        igst_amount = tax_amount if can_split_tax and not is_intra_state else 0
        line_total = round(taxable_value + tax_amount, 2)

        total_amount += line_total

        sale_items_data.append({
            "product": product,
            "quantity": item.quantity,
            "price": product.price,
            "cost_price": product.cost_price,
            "subtotal": line_total,
            "product_name": product.product_name,
            "hsn_code": product.hsn_code,
            "batch_no": product.batch_no,
            "mfg_date": product.mfg_date,
            "expiry_date": product.expiry_date,
            "mrp": product.mrp,
            "discount_percent": discount_percent,
            "discount_amount": discount_value,
            "gst_rate": gst_rate,
            "taxable_value": taxable_value,
            "cgst_amount": cgst_amount,
            "sgst_amount": sgst_amount,
            "igst_amount": igst_amount,
            "tax_amount": tax_amount,
            "line_total": line_total,
        })

    total_discount = round(sum(item["discount_amount"] for item in sale_items_data), 2)
    total_taxable = round(sum(item["taxable_value"] for item in sale_items_data), 2)
    total_cgst = round(sum(item["cgst_amount"] for item in sale_items_data), 2)
    total_sgst = round(sum(item["sgst_amount"] for item in sale_items_data), 2)
    total_igst = round(sum(item["igst_amount"] for item in sale_items_data), 2)
    total_gst = round(sum(item["tax_amount"] for item in sale_items_data), 2)
    tax_type = (
        "intra-state" if is_intra_state
        else "inter-state" if can_split_tax
        else "unclassified"
    )
    if customer and customer.state:
        place_of_supply = customer.state
    elif customer_state_code:
        place_of_supply = f"State code {customer_state_code}"
    else:
        place_of_supply = shop_profile["state"]

    new_sale = Sale(
        customer_id=sale.customer_id,
        total_amount=round(total_amount, 2),
        payment_method=sale.payment_method,
        invoice_number=f"TEMP-{uuid4().hex}",
        customer_name_snapshot=customer.customer_name if customer else None,
        customer_phone_snapshot=customer.phone if customer else None,
        customer_address_snapshot=customer.address if customer else None,
        customer_gstin_snapshot=customer.gstin if customer else None,
        customer_state_snapshot=customer.state if customer else None,
        place_of_supply=place_of_supply,
        tax_type=tax_type,
        taxable_amount=total_taxable,
        discount_amount=total_discount,
        cgst_amount=total_cgst,
        sgst_amount=total_sgst,
        igst_amount=total_igst,
        gst_amount=total_gst,
    )

    db.add(new_sale)
    db.flush()
    new_sale.invoice_number = f"INV-{new_sale.sale_id:06d}"

    for item_data in sale_items_data:

        new_item = SaleItem(
            sale_id=new_sale.sale_id,
            product_id=item_data["product"].product_id,
            quantity=item_data["quantity"],
            price=item_data["price"],
            cost_price=item_data["cost_price"],
            subtotal=item_data["subtotal"],
            product_name=item_data["product_name"],
            hsn_code=item_data["hsn_code"],
            batch_no=item_data["batch_no"],
            mfg_date=item_data["mfg_date"],
            expiry_date=item_data["expiry_date"],
            mrp=item_data["mrp"],
            discount_percent=item_data["discount_percent"],
            discount_amount=item_data["discount_amount"],
            gst_rate=item_data["gst_rate"],
            taxable_value=item_data["taxable_value"],
            cgst_amount=item_data["cgst_amount"],
            sgst_amount=item_data["sgst_amount"],
            igst_amount=item_data["igst_amount"],
            tax_amount=item_data["tax_amount"],
            line_total=item_data["line_total"],
        )

        db.add(new_item)

        item_data["product"].stock -= item_data["quantity"]

    try:
        db.commit()
        db.refresh(new_sale)

    except Exception:
        db.rollback()
        raise

    return {
        "message": "Sale created successfully",
        "sale_id": new_sale.sale_id,
        "total_amount": new_sale.total_amount
    }


# -------------------------
# SALE INVOICE
# -------------------------

@app.get("/sales/{sale_id}/invoice")
def get_sale_invoice(
    sale_id: int,
    db: Session = Depends(get_db)
):
    sale = db.query(Sale).filter(Sale.sale_id == sale_id).first()
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")
    customer = None
    if sale.customer_id:
        customer = db.query(Customer).filter(Customer.customer_id == sale.customer_id).first()

    rows = db.query(SaleItem, Product.product_name).outerjoin(
        Product, Product.product_id == SaleItem.product_id
    ).filter(SaleItem.sale_id == sale_id).all()
    seller = get_shop_profile()
    customer_data = serialize_sale_customer(sale, customer)
    items = [serialize_sale_item(item, current_name) for item, current_name in rows]
    place_of_supply_code = (
        get_customer_state_code(customer_data) if customer_data
        else seller["state_code"]
    )
    if sale.tax_type == "intra-state":
        tax_treatment = "CGST + SGST"
    elif sale.tax_type == "inter-state":
        tax_treatment = "IGST"
    elif not seller["state_code"] or not place_of_supply_code:
        tax_treatment = "GST (state split unavailable)"
    elif seller["state_code"] == place_of_supply_code:
        tax_treatment = "CGST + SGST"
    else:
        tax_treatment = "IGST"

    return {
        "sale_id": sale.sale_id,
        "invoice_number": sale.invoice_number or f"INV-{sale.sale_id:06d}",
        "customer_id": sale.customer_id,
        "customer": customer_data,
        "seller": seller,
        "place_of_supply": (
            sale.place_of_supply or (
                customer_data["state"] if customer_data and customer_data["state"]
                else seller["state"]
            )
        ),
        "place_of_supply_code": place_of_supply_code,
        "tax_treatment": tax_treatment,
        "items": items,
        "discount_amount": float(
            sale.discount_amount if sale.discount_amount is not None
            else sum(item["discount_amount"] for item in items)
        ),
        "taxable_amount": float(
            sale.taxable_amount if sale.taxable_amount is not None
            else sum(item["taxable_value"] for item in items)
        ),
        "cgst_amount": float(
            sale.cgst_amount if sale.cgst_amount is not None
            else sum(item["cgst_amount"] for item in items)
        ),
        "sgst_amount": float(
            sale.sgst_amount if sale.sgst_amount is not None
            else sum(item["sgst_amount"] for item in items)
        ),
        "igst_amount": float(
            sale.igst_amount if sale.igst_amount is not None
            else sum(item["igst_amount"] for item in items)
        ),
        "gst_amount": float(
            sale.gst_amount if sale.gst_amount is not None
            else sum(item["tax_amount"] for item in items)
        ),
        "total_amount": float(sale.total_amount or 0),
        "payment_method": sale.payment_method,
        "sale_date": sale.sale_date
    }


# -------------------------
# GET SINGLE SALE
# -------------------------

@app.get("/sales/{sale_id}")
def get_sale(
    sale_id: int,
    db: Session = Depends(get_db)
):
    sale = db.query(Sale).filter(
        Sale.sale_id == sale_id
    ).first()

    if not sale:
        raise HTTPException(
            status_code=404,
            detail="Sale not found"
        )
    customer = None

    if sale.customer_id:
        customer = db.query(Customer).filter(
            Customer.customer_id == sale.customer_id
        ).first()

    rows = db.query(SaleItem, Product.product_name).outerjoin(
        Product, Product.product_id == SaleItem.product_id
    ).filter(SaleItem.sale_id == sale_id).all()
    items = [serialize_sale_item(item, current_name) for item, current_name in rows]

    return {
        "sale_id": sale.sale_id,
        "customer": customer,
        "total_amount": sale.total_amount,
        "payment_method": sale.payment_method,
        "sale_date": sale.sale_date,
        "items": items
    }


# -------------------------
# SALE ITEMS
# -------------------------

@app.get("/sales/{sale_id}/items")
def get_sale_items(
    sale_id: int,
    db: Session = Depends(get_db)
):
    sale = db.query(Sale).filter(Sale.sale_id == sale_id).first()
    if not sale:
        raise HTTPException(status_code=404, detail="Sale not found")
    rows = db.query(SaleItem, Product.product_name).outerjoin(
        Product, Product.product_id == SaleItem.product_id
    ).filter(SaleItem.sale_id == sale_id).all()
    return [serialize_sale_item(item, current_name) for item, current_name in rows]


# -------------------------
# GET SALES
# -------------------------

@app.get("/sales")
def get_sales(
    start_date: str | None = None,
    end_date: str | None = None,
    db: Session = Depends(get_db)
):
    query = db.query(Sale)

    # Validate and apply start date
    if start_date:
        try:
            start = date.fromisoformat(start_date)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="Invalid start_date. Use YYYY-MM-DD"
            )

        query = query.filter(
            func.date(Sale.sale_date) >= start
        )

    # Validate and apply end date
    if end_date:
        try:
            end = date.fromisoformat(end_date)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="Invalid end_date. Use YYYY-MM-DD"
            )

        query = query.filter(
            func.date(Sale.sale_date) <= end
        )

    sales = query.order_by(
        Sale.sale_date.desc()
    ).all()

    result = []
    for sale in sales:
        customer = db.query(Customer).filter(Customer.customer_id == sale.customer_id).first() if sale.customer_id else None
        result.append({
            "sale_id": sale.sale_id,
            "invoice_number": sale.invoice_number or f"INV-{sale.sale_id:06d}",
            "customer_id": sale.customer_id,
            "customer_name": sale.customer_name_snapshot or (
                customer.customer_name if customer else "Walk-in Customer"
            ),
            "customer_phone": sale.customer_phone_snapshot or (
                customer.phone if customer else None
            ),
            "total_amount": float(sale.total_amount),
            "payment_method": sale.payment_method,
            "sale_date": sale.sale_date
        })
    return result

# =========================================================
# CUSTOMERS
# =========================================================

# -------------------------
# CREATE CUSTOMER
# STAFF + ADMIN
# -------------------------

@app.post("/customers")
def create_customer(
    customer: CustomerCreate,
    db: Session = Depends(get_db)
):
    if customer.gstin and len(customer.gstin.strip()) != 15:
        raise HTTPException(status_code=400, detail="GSTIN must contain exactly 15 characters")

    state_code = resolve_customer_state_code(
        customer.state_code,
        customer.gstin,
        customer.state,
    )
    new_customer = Customer(
        customer_name=customer.customer_name,
        phone=customer.phone,
        email=customer.email,
        address=customer.address,
        gstin=customer.gstin.strip().upper() if customer.gstin else None,
        state=customer.state,
        state_code=state_code,
    )

    db.add(new_customer)
    db.commit()
    db.refresh(new_customer)

    return new_customer


# -------------------------
# GET CUSTOMERS
# -------------------------

@app.get("/customers")
def get_customers(
    skip: int = 0,
    limit: int = 10,
    db: Session = Depends(get_db)
):
    customers = db.query(Customer).filter(
        Customer.is_active == True
    ).order_by(
        Customer.customer_id.desc()
    ).offset(
        skip
    ).limit(
        limit
    ).all()

    return customers


@app.get("/customers/inactive")
def get_inactive_customers(
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    customers = db.query(Customer).filter(
        Customer.is_active == False
    ).order_by(Customer.customer_id).all()

    return [
        {
            "customer_id": customer.customer_id,
            "customer_name": customer.customer_name,
            "phone": customer.phone,
            "email": customer.email,
            "address": customer.address,
            "gstin": getattr(customer, "gstin", None),
            "state": getattr(customer, "state", None),
            "state_code": get_customer_state_code(customer),
            "is_active": customer.is_active,
            "created_at": customer.created_at
        }
        for customer in customers
    ]


# -------------------------
# SEARCH CUSTOMERS
# -------------------------

@app.get("/customers/search")
def search_customers(
    name: str = "",
    phone: str = "",
    db: Session = Depends(get_db)
):
    query = db.query(Customer).filter(
        Customer.is_active == True
    )

    if name:
        query = query.filter(
            Customer.customer_name.ilike(f"%{name}%")
        )

    if phone:
        query = query.filter(
            Customer.phone.ilike(f"%{phone}%")
        )

    return query.all()


# -------------------------
# GET SINGLE CUSTOMER
# -------------------------

@app.get("/customers/{customer_id}")
def get_customer(
    customer_id: int,
    db: Session = Depends(get_db)
):
    customer = db.query(Customer).filter(
        Customer.customer_id == customer_id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Customer not found"
        )

    return customer


# -------------------------
# CUSTOMER SALES
# -------------------------

@app.get("/customers/{customer_id}/sales")
def get_customer_sales(
    customer_id: int,
    db: Session = Depends(get_db)
):
    customer = db.query(Customer).filter(
        Customer.customer_id == customer_id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Customer not found"
        )

    return db.query(Sale).filter(
        Sale.customer_id == customer_id
    ).order_by(Sale.sale_id.desc()).all()


@app.get("/customers/{customer_id}/statement")
def get_customer_statement(
    customer_id: int,
    db: Session = Depends(get_db)
):
    customer = db.query(Customer).filter(
        Customer.customer_id == customer_id
    ).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")

    sales = db.query(Sale).filter(
        Sale.customer_id == customer_id
    ).order_by(Sale.sale_id.desc()).all()
    sale_ids = [sale.sale_id for sale in sales]
    sale_items = {}
    if sale_ids:
        rows = db.query(SaleItem, Product.product_name).outerjoin(
            Product, Product.product_id == SaleItem.product_id
        ).filter(SaleItem.sale_id.in_(sale_ids)).all()
        for item, current_name in rows:
            sale_items.setdefault(item.sale_id, []).append(
                serialize_sale_item(
                    item,
                    current_name,
                )
            )

    return {
        "seller": get_shop_profile(),
        "customer": {
            "customer_id": customer.customer_id,
            "customer_name": customer.customer_name,
            "phone": customer.phone,
            "email": customer.email,
            "address": customer.address,
            "gstin": customer.gstin,
            "state": customer.state,
            "state_code": get_customer_state_code(customer),
        },
        "sales": [
            {
                "sale_id": sale.sale_id,
                "invoice_number": sale.invoice_number or f"INV-{sale.sale_id:06d}",
                "sale_date": sale.sale_date,
                "payment_method": sale.payment_method,
                "total_amount": float(sale.total_amount or 0),
                "customer": serialize_sale_customer(sale, customer),
                "place_of_supply": sale.place_of_supply or customer.state,
                "tax_type": sale.tax_type,
                "discount_amount": float(sale.discount_amount or 0),
                "taxable_amount": float(sale.taxable_amount or 0),
                "cgst_amount": float(sale.cgst_amount or 0),
                "sgst_amount": float(sale.sgst_amount or 0),
                "igst_amount": float(sale.igst_amount or 0),
                "gst_amount": float(sale.gst_amount or 0),
                "items": sale_items.get(sale.sale_id, []),
            }
            for sale in sales
        ],
    }


# -------------------------
# UPDATE CUSTOMER
# STAFF + ADMIN
# -------------------------

@app.put("/customers/{customer_id}")
def update_customer(
    customer_id: int,
    customer: CustomerCreate,
    db: Session = Depends(get_db)
):
    if customer.gstin and len(customer.gstin.strip()) != 15:
        raise HTTPException(status_code=400, detail="GSTIN must contain exactly 15 characters")

    state_code = resolve_customer_state_code(
        customer.state_code,
        customer.gstin,
        customer.state,
    )
    existing_customer = db.query(Customer).filter(
        Customer.customer_id == customer_id
    ).first()

    if not existing_customer:
        raise HTTPException(
            status_code=404,
            detail="Customer not found"
        )

    existing_customer.customer_name = customer.customer_name
    existing_customer.phone = customer.phone
    existing_customer.email = customer.email
    existing_customer.address = customer.address
    existing_customer.gstin = customer.gstin.strip().upper() if customer.gstin else None
    existing_customer.state = customer.state
    existing_customer.state_code = state_code

    db.commit()
    db.refresh(existing_customer)

    return existing_customer


# -------------------------
# DELETE / DEACTIVATE CUSTOMER
# ADMIN ONLY
# -------------------------

@app.delete("/customers/{customer_id}")
def delete_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    customer = db.query(Customer).filter(
        Customer.customer_id == customer_id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Customer not found"
        )

    customer.is_active = False

    db.commit()
    db.refresh(customer)

    return {
        "message": "Customer deactivated successfully",
        "customer_id": customer.customer_id
    }


# -------------------------
# RESTORE CUSTOMER
# ADMIN ONLY
# -------------------------

@app.put("/customers/{customer_id}/restore")
def restore_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(get_current_admin)
):
    customer = db.query(Customer).filter(
        Customer.customer_id == customer_id
    ).first()

    if not customer:
        raise HTTPException(
            status_code=404,
            detail="Customer not found"
        )

    customer.is_active = True

    db.commit()
    db.refresh(customer)

    return {
        "message": "Customer restored successfully",
        "customer_id": customer.customer_id
    }


# =========================================================
# REPORTS
# =========================================================

@app.get("/reports/tax-sales")
def get_tax_sales_report(
    db: Session = Depends(get_db)
):
    sales = db.query(Sale).order_by(Sale.sale_date.desc()).all()
    sale_ids = [sale.sale_id for sale in sales]
    sale_items = {}
    if sale_ids:
        rows = db.query(SaleItem, Product.product_name).outerjoin(
            Product, Product.product_id == SaleItem.product_id
        ).filter(SaleItem.sale_id.in_(sale_ids)).all()
        for item, current_name in rows:
            sale_items.setdefault(item.sale_id, []).append(
                serialize_sale_item(
                    item,
                    current_name,
                )
            )

    customer_ids = {
        sale.customer_id for sale in sales if sale.customer_id is not None
    }
    customers = {}
    if customer_ids:
        customers = {
            customer.customer_id: customer
            for customer in db.query(Customer).filter(
                Customer.customer_id.in_(customer_ids)
            ).all()
        }

    report_sales = []
    for sale in sales:
        customer = customers.get(sale.customer_id)
        report_sales.append({
            "sale_id": sale.sale_id,
            "invoice_number": sale.invoice_number or f"INV-{sale.sale_id:06d}",
            "sale_date": sale.sale_date,
            "payment_method": sale.payment_method,
            "total_amount": float(sale.total_amount or 0),
            "customer": serialize_sale_customer(sale, customer),
            "place_of_supply": sale.place_of_supply or (
                customer.state if customer else get_shop_profile()["state"]
            ),
            "tax_type": sale.tax_type,
            "discount_amount": float(sale.discount_amount or 0),
            "taxable_amount": float(sale.taxable_amount or 0),
            "cgst_amount": float(sale.cgst_amount or 0),
            "sgst_amount": float(sale.sgst_amount or 0),
            "igst_amount": float(sale.igst_amount or 0),
            "gst_amount": float(sale.gst_amount or 0),
            "items": sale_items.get(sale.sale_id, []),
        })

    return {
        "seller": get_shop_profile(),
        "sales": report_sales,
    }

# -------------------------
# CUSTOMER SALES REPORT
# -------------------------

@app.get("/reports/customer-sales")
def get_customer_sales_summary(
    db: Session = Depends(get_db)
):
    results = db.query(
        Sale.customer_id,
        Customer.customer_name,
        func.count(Sale.sale_id).label("total_sales"),
        func.sum(Sale.total_amount).label("total_amount")
    ).join(
        Customer,
        Customer.customer_id == Sale.customer_id
    ).group_by(
        Sale.customer_id,
        Customer.customer_name
    ).order_by(
        func.sum(Sale.total_amount).desc()
    ).all()

    return [
        {
            "customer_id": customer_id,
            "customer_name": customer_name,
            "total_sales": total_sales,
            "total_amount": total_amount
        }
        for customer_id,
        customer_name,
        total_sales,
        total_amount in results
    ]


# -------------------------
# PRODUCT SALES REPORT
# -------------------------

@app.get("/reports/product-sales")
def get_product_sales(
    db: Session = Depends(get_db)
):
    results = db.query(
        SaleItem.product_id,
        Product.product_name,
        func.sum(SaleItem.quantity).label("total_quantity"),
        func.sum(SaleItem.subtotal).label("total_amount")
    ).join(
        Product,
        Product.product_id == SaleItem.product_id
    ).group_by(
        SaleItem.product_id,
        Product.product_name
    ).order_by(
        func.sum(SaleItem.quantity).desc()
    ).all()

    return [
        {
            "product_id": product_id,
            "product_name": product_name,
            "total_quantity": total_quantity,
            "total_amount": total_amount
        }
        for product_id,
        product_name,
        total_quantity,
        total_amount in results
    ]


# -------------------------
# PAYMENT SUMMARY
# -------------------------

@app.get("/reports/payment-summary")
def get_payment_summary(
    db: Session = Depends(get_db)
):
    results = db.query(
        Sale.payment_method,
        func.count(Sale.sale_id).label("total_sales"),
        func.sum(Sale.total_amount).label("total_amount")
    ).group_by(
        Sale.payment_method
    ).all()

    return [
        {
            "payment_method": payment_method,
            "total_sales": total_sales,
            "total_amount": total_amount
        }
        for payment_method,
        total_sales,
        total_amount in results
    ]


# -------------------------
# DAILY SALES
# -------------------------

@app.get("/reports/daily-sales")
def get_daily_sales(
    db: Session = Depends(get_db)
):
    today = date.today()

    total_sales = db.query(Sale).filter(
        cast(Sale.sale_date, Date) == today
    ).count()

    total_revenue = db.query(
        func.sum(Sale.total_amount)
    ).filter(
        cast(Sale.sale_date, Date) == today
    ).scalar() or 0

    return {
        "date": today,
        "total_sales": total_sales,
        "total_revenue": total_revenue
    }


# -------------------------
# DASHBOARD
# -------------------------

@app.get("/dashboard")
def get_dashboard(
    db: Session = Depends(get_db)
):
    total_sales = db.query(Sale).count()

    total_revenue = db.query(
        func.sum(Sale.total_amount)
    ).scalar() or 0

    total_customers = db.query(Customer).filter(
        Customer.is_active == True
    ).count()

    total_products = db.query(Product).count()

    return {
        "total_sales": total_sales,
        "total_revenue": total_revenue,
        "total_customers": total_customers,
        "total_products": total_products
    }


# -------------------------
# PROFIT REPORT
# -------------------------

@app.get("/reports/profit")
def get_profit_report(
    db: Session = Depends(get_db)
):
    result = db.query(
        func.sum(SaleItem.subtotal).label("total_revenue"),
        func.sum(
            SaleItem.cost_price * SaleItem.quantity
        ).label("total_cost")
    ).first()

    total_revenue = result.total_revenue or 0
    total_cost = result.total_cost or 0
    total_profit = total_revenue - total_cost

    return {
        "total_revenue": total_revenue,
        "total_cost": total_cost,
        "total_profit": total_profit
    }


# -------------------------
# PRODUCT PROFIT REPORT
# -------------------------

@app.get("/reports/product-profit")
def get_product_profit(
    db: Session = Depends(get_db)
):
    results = db.query(
        SaleItem.product_id,
        Product.product_name,
        func.sum(SaleItem.quantity).label("total_quantity"),
        func.sum(SaleItem.subtotal).label("total_revenue"),
        func.sum(
            SaleItem.cost_price * SaleItem.quantity
        ).label("total_cost")
    ).join(
        Product,
        Product.product_id == SaleItem.product_id
    ).group_by(
        SaleItem.product_id,
        Product.product_name
    ).all()

    return [
        {
            "product_id": product_id,
            "product_name": product_name,
            "total_quantity": total_quantity,
            "total_revenue": total_revenue,
            "total_cost": total_cost,
            "total_profit": total_revenue - total_cost
        }
        for product_id,
        product_name,
        total_quantity,
        total_revenue,
        total_cost in results
    ]