const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether text can be a row's id. Anything else is not looked up: the database would refuse it. */
export const isUuid = (value: string) => UUID.test(value);
