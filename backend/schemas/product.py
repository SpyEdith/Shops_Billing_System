from pydantic import BaseModel


class ProductCreate(BaseModel):
    product_name: str
    price: float
    cost_price: float = 0
    stock: int = 0
    low_stock_threshold: int = 5
    hsn_code: str | None = None
    batch_no: str | None = None
    mfg_date: str | None = None
    expiry_date: str | None = None
    mrp: float | None = None
    gst_rate: float = 0
    discount_percent: float = 0