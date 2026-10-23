class DomainError(Exception):
    """Base error for business rules independent from transport concerns."""


class DomainPermissionError(DomainError):
    pass


class InvalidTicketTransitionError(DomainError):
    pass


class DomainValidationError(DomainError):
    pass


class DomainResourceNotFoundError(DomainError):
    pass
