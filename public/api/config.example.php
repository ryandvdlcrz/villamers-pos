<?php
declare(strict_types=1);

/**
 * Copy this file to config.php on Hostinger and fill in your MySQL credentials
 * from hPanel -> Databases -> Management.
 *
 * Leave setup_secret empty ('') in normal operation so /api/setup.php stays disabled.
 * Set it temporarily to a long random string only when creating/resetting staff accounts.
 */
return [
    'db_host' => 'localhost',
    'db_port' => 3306,
    'db_name' => 'YOUR_HOSTINGER_DB_NAME',
    'db_user' => 'YOUR_HOSTINGER_DB_USER',
    'db_pass' => 'YOUR_HOSTINGER_DB_PASSWORD',
    'timezone' => 'Asia/Manila',
    'session_name' => 'villamers_pos_sid',
    'setup_secret' => '',
];
