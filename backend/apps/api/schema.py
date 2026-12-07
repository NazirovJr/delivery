from pathlib import Path

from ariadne import ScalarType, load_schema_from_path, make_executable_schema

from .resolvers import (  # noqa: F401 (register fields)
    catalog,
    config,
    customer,
    office,
    rider,
    store,
    store_menu,
    subscriptions,
)

type_defs = load_schema_from_path(str(Path(__file__).parent / "schema.graphql"))

# Input objects and enums are scalars (see the note at the top of schema.graphql).
# Ariadne's default scalar handling passes values through unchanged and parses
# object/list literals, including variables used inside them.
scalars = [ScalarType(name) for name in (
    "JSON", "AddressInput", "OrderInput", "ScheduleData", "ReviewInput", "ChatMessageInput", "MessageInput",
    "SupportTicketInput", "SingleUserSupportTicketsInput", "TicketMessagesInput", "UserInput", "UpdateUser",
    "RiderInput", "BussinessDetailsInput", "LicenseDetailsInput", "VehicleDetailsInput", "TimingsInput",
    "DayScheduleInput", "PaginationInput", "DateFilter", "UserTypeEnum", "OrderTypeEnum", "PaymentMethodEnum",
)]

schema = make_executable_schema(type_defs, config.query, config.mutation, subscriptions.subscription, *scalars)
