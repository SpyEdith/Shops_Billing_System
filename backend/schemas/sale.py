from pydantic import BaseModel


class SaleItemCreate(BaseModel):
    product_id: int
    quantity: int


class SaleCreate(BaseModel):
    customer_id: int | None = None
    payment_method: str = "Cash"
    items: list[SaleItemCreate]