from pydantic import BaseModel


class CustomerCreate(BaseModel):
    customer_name: str
    phone: str | None = None
    email: str | None = None
    address: str | None = None
    gstin: str | None = None
    state: str | None = None
    state_code: str | None = None