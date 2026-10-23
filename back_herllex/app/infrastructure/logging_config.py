import logging


def configure_logging(environment: str) -> None:
    level = logging.INFO if environment == "development" else logging.WARNING
    logging.basicConfig(level=level, format="%(levelname)s [%(name)s] %(message)s")
