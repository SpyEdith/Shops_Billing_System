from sqlalchemy import Column, Integer, Numeric, String, TIMESTAMP
from sqlalchemy.sql import func

from db import Base


class Sale(Base):
    __tablename__ = "sales"

    sale_id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, nullable=True)
    total_amount = Column(Numeric(10, 2), nullable=False)
    payment_method = Column(String(20), default="Cash")
    sale_date = Column(
        TIMESTAMP,
        server_default=func.current_timestamp()
    )
    invoice_number = Column(String(50), nullable=True)
    customer_name_snapshot = Column(String(100), nullable=True)
    customer_phone_snapshot = Column(String(15), nullable=True)
    customer_address_snapshot = Column(String(255), nullable=True)
    customer_gstin_snapshot = Column(String(15), nullable=True)
    customer_state_snapshot = Column(String(100), nullable=True)
    place_of_supply = Column(String(100), nullable=True)
    tax_type = Column(String(20), nullable=True)
    taxable_amount = Column(Numeric(10, 2), nullable=True)
    discount_amount = Column(Numeric(10, 2), nullable=True)
    cgst_amount = Column(Numeric(10, 2), nullable=True)
    sgst_amount = Column(Numeric(10, 2), nullable=True)
    igst_amount = Column(Numeric(10, 2), nullable=True)
    gst_amount = Column(Numeric(10, 2), nullable=True)