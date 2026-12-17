<?php
// config.php - database settings. Every PHP page loads this file first.

$db_host = "localhost";
$db_user = "root";
$db_pass = "";
$db_name = "dolphin_crm";

// Keep the user logged in between pages.
session_start();


date_default_timezone_set("America/Jamaica");

// Make MySQL problems show up as errors to catch.
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

try {
    $conn = new mysqli($db_host, $db_user, $db_pass, $db_name);
    $conn->set_charset("utf8mb4");
} catch (Exception $e) {
    // Send the problem back so it is easy to see on the page.
    header("Content-Type: application/json");
    echo json_encode(array(
        "ok" => false,
        "errors" => array("Could not connect to the database: " . $e->getMessage())
    ));
    exit;
}
