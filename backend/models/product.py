from sqlalchemy import Column, Integer, String, Numeric, TIMESTAMP
from sqlalchemy.sql import func

from db import Base


class Product(Base):
    __tablename__ = "products"

    product_id = Column(Integer, primary_key=True, index=True)
    product_name = Column(String(100), nullable=False)
    price = Column(Numeric(10, 2), nullable=False)
    cost_price = Column(Numeric(10, 2), nullable=False, default=0)
    stock = Column(Integer, default=0)
    low_stock_threshold = Column(Integer, default=5)
    hsn_code = Column(String(20), nullable=True)
    batch_no = Column(String(50), nullable=True)
    mfg_date = Column(String(20), nullable=True)
    expiry_date = Column(String(20), nullable=True)
    mrp = Column(Numeric(10, 2), nullable=True)
    gst_rate = Column(Numeric(5, 2), nullable=False, default=0)
    discount_percent = Column(Numeric(5, 2), nullable=False, default=0)
    created_at = Column(TIMESTAMP, server_default=func.current_timestamp())