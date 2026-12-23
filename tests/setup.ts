import process from 'node:process';

// The test bus stands in for the system bus as well, so no test can reach the asusd of the computer running it.
process.env.DBUS_SYSTEM_BUS_ADDRESS = process.env.DBUS_SESSION_BUS_ADDRESS;
