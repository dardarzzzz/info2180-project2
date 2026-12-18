<?php

require "config.php";
header("Content-Type: application/json");

function send($data) {
    echo json_encode($data);
    exit;
}

function send_errors($errors) {
    send(array("ok" => false, "errors" => $errors));
}

function clean($text) {
    return trim(strip_tags($text));
}

function post($name) {
    if (isset($_POST[$name])) {
        return clean($_POST[$name]);
    }
    return "";
}

function must_be_logged_in() {
    if (!isset($_SESSION["user"])) {
        http_response_code(401);
        send_errors(array("Please log in first."));
    }
}

function must_be_admin() {
    must_be_logged_in();
    if ($_SESSION["user"]["role"] != "Admin") {
        send_errors(array("Only an administrator can do that."));
    }
}

function get_contact($conn, $id) {
    $id = (int)$id;

    $sql = "SELECT c.*,
                   CONCAT(cb.firstname, ' ', cb.lastname) AS created_by_name,
                   CONCAT(a.firstname, ' ', a.lastname) AS assigned_to_name
            FROM contacts c
            JOIN users cb ON cb.id = c.created_by
            JOIN users a ON a.id = c.assigned_to
            WHERE c.id = " . $id;
    $result = $conn->query($sql);
    $contact = $result->fetch_assoc();

    if (!$contact) {
        send_errors(array("Contact not found."));
    }

    $notes = array();
    $sql = "SELECT n.id, n.comment, n.created_at,
                   CONCAT(u.firstname, ' ', u.lastname) AS author
            FROM notes n
            JOIN users u ON u.id = n.created_by
            WHERE n.contact_id = " . $id . "
            ORDER BY n.created_at ASC, n.id ASC";
    $result = $conn->query($sql);
    while ($row = $result->fetch_assoc()) {
        $notes[] = $row;
    }

    return array("contact" => $contact, "notes" => $notes);
}

$action = "";
if (isset($_GET["action"])) {
    $action = $_GET["action"];
}

try {

    if ($action == "session") {
        $user = null;
        if (isset($_SESSION["user"])) {
            $user = $_SESSION["user"];
        }
        send(array("ok" => true, "user" => $user));
    }

    elseif ($action == "login") {
        $email = post("email");
        $password = "";
        if (isset($_POST["password"])) {
            $password = $_POST["password"];
        }

        $errors = array();
        if ($email == "" || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errors[] = "Enter a valid email address.";
        }
        if ($password == "") {
            $errors[] = "Enter your password.";
        }
        if (count($errors) > 0) {
            send_errors($errors);
        }

        $stmt = $conn->prepare("SELECT id, firstname, lastname, email, role, password FROM users WHERE email = ?");
        $stmt->bind_param("s", $email);
        $stmt->execute();
        $user = $stmt->get_result()->fetch_assoc();

        if (!$user || !password_verify($password, $user["password"])) {
            send_errors(array("Incorrect email or password."));
        }

        $_SESSION["user"] = array(
            "id" => (int)$user["id"],
            "firstname" => $user["firstname"],
            "lastname" => $user["lastname"],
            "email" => $user["email"],
            "role" => $user["role"]
        );
        send(array("ok" => true, "user" => $_SESSION["user"]));
    }

    elseif ($action == "logout") {
        session_destroy();
        send(array("ok" => true));
    }

    elseif ($action == "users") {
        must_be_admin();
        $users = array();
        $result = $conn->query("SELECT id, firstname, lastname, email, role, created_at FROM users ORDER BY created_at DESC");
        while ($row = $result->fetch_assoc()) {
            $users[] = $row;
        }
        send(array("ok" => true, "users" => $users));
    }

    elseif ($action == "user_options") {
        must_be_logged_in();
        $users = array();
        $result = $conn->query("SELECT id, firstname, lastname FROM users ORDER BY firstname");
        while ($row = $result->fetch_assoc()) {
            $users[] = $row;
        }
        send(array("ok" => true, "users" => $users));
    }

    elseif ($action == "add_user") {
        must_be_admin();

        $firstname = post("firstname");
        $lastname = post("lastname");
        $email = post("email");
        $role = post("role");
        $password = "";
        if (isset($_POST["password"])) {
            $password = $_POST["password"];
        }

        $errors = array();
        if ($firstname == "") {
            $errors[] = "First name is required.";
        }
        if ($lastname == "") {
            $errors[] = "Last name is required.";
        }
        if ($email == "" || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errors[] = "Enter a valid email address.";
        }

        if (!preg_match("/^(?=.*[0-9])(?=.*[a-z])(?=.*[A-Z]).{8,}$/", $password)) {
            $errors[] = "Password needs at least 8 characters, a number, a lowercase letter and a capital letter.";
        }
        if ($role != "Admin" && $role != "Member") {
            $errors[] = "Choose a role of Admin or Member.";
        }

        if (count($errors) == 0) {
            $stmt = $conn->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->bind_param("s", $email);
            $stmt->execute();
            if ($stmt->get_result()->fetch_assoc()) {
                $errors[] = "A user with that email already exists.";
            }
        }
        if (count($errors) > 0) {
            send_errors($errors);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $now = date("Y-m-d H:i:s");

        $stmt = $conn->prepare("INSERT INTO users (firstname, lastname, password, email, role, created_at) VALUES (?, ?, ?, ?, ?, ?)");
        $stmt->bind_param("ssssss", $firstname, $lastname, $hash, $email, $role, $now);
        $stmt->execute();

        send(array("ok" => true, "message" => "User " . $firstname . " " . $lastname . " was added."));
    }

    elseif ($action == "contacts") {
        must_be_logged_in();

        $filter = "all";
        if (isset($_GET["filter"])) {
            $filter = $_GET["filter"];
        }

        $sql = "SELECT id, title, firstname, lastname, email, company, type FROM contacts";
        if ($filter == "sales") {
            $sql = $sql . " WHERE type = 'Sales Lead'";
        } elseif ($filter == "support") {
            $sql = $sql . " WHERE type = 'Support'";
        } elseif ($filter == "mine") {
            $sql = $sql . " WHERE assigned_to = " . (int)$_SESSION["user"]["id"];
        }
        $sql = $sql . " ORDER BY lastname, firstname";

        $contacts = array();
        $result = $conn->query($sql);
        while ($row = $result->fetch_assoc()) {
            $contacts[] = $row;
        }
        send(array("ok" => true, "contacts" => $contacts));
    }

    elseif ($action == "add_contact") {
        must_be_logged_in();

        $title = post("title");
        $firstname = post("firstname");
        $lastname = post("lastname");
        $email = post("email");
        $telephone = post("telephone");
        $company = post("company");
        $type = post("type");
        $assigned_to = (int)post("assigned_to");

        $errors = array();
        $allowed_titles = array("Mr", "Mrs", "Ms", "Dr", "Prof");
        if (!in_array($title, $allowed_titles)) {
            $errors[] = "Choose a title.";
        }
        if ($firstname == "") {
            $errors[] = "First name is required.";
        }
        if ($lastname == "") {
            $errors[] = "Last name is required.";
        }
        if ($email == "" || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $errors[] = "Enter a valid email address.";
        }

        if (!preg_match("/^[0-9+\-\s().]{7,25}$/", $telephone)) {
            $errors[] = "Enter a valid telephone number.";
        }
        if ($company == "") {
            $errors[] = "Company is required.";
        }
        if ($type != "Sales Lead" && $type != "Support") {
            $errors[] = "Choose Sales Lead or Support.";
        }

        $result = $conn->query("SELECT id FROM users WHERE id = " . $assigned_to);
        if (!$result->fetch_assoc()) {
            $errors[] = "Choose who the contact is assigned to.";
        }
        if (count($errors) > 0) {
            send_errors($errors);
        }

        $now = date("Y-m-d H:i:s");
        $created_by = (int)$_SESSION["user"]["id"];

        $stmt = $conn->prepare("INSERT INTO contacts (title, firstname, lastname, email, telephone, company, type, assigned_to, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->bind_param("sssssssiiss", $title, $firstname, $lastname, $email, $telephone, $company, $type, $assigned_to, $created_by, $now, $now);
        $stmt->execute();

        send(array("ok" => true, "message" => $firstname . " " . $lastname . " was added to your contacts."));
    }

    elseif ($action == "contact") {
        must_be_logged_in();
        $id = 0;
        if (isset($_GET["id"])) {
            $id = $_GET["id"];
        }
        $data = get_contact($conn, $id);
        $data["ok"] = true;
        send($data);
    }

    elseif ($action == "assign") {
        must_be_logged_in();
        $id = (int)post("id");
        $my_id = (int)$_SESSION["user"]["id"];
        $now = date("Y-m-d H:i:s");

        $stmt = $conn->prepare("UPDATE contacts SET assigned_to = ?, updated_at = ? WHERE id = ?");
        $stmt->bind_param("isi", $my_id, $now, $id);
        $stmt->execute();

        $data = get_contact($conn, $id);
        $data["ok"] = true;
        $data["message"] = "Contact assigned to you.";
        send($data);
    }

    elseif ($action == "switch_type") {
        must_be_logged_in();
        $id = (int)post("id");

        $data = get_contact($conn, $id);
        if ($data["contact"]["type"] == "Sales Lead") {
            $new_type = "Support";
        } else {
            $new_type = "Sales Lead";
        }
        $now = date("Y-m-d H:i:s");

        $stmt = $conn->prepare("UPDATE contacts SET type = ?, updated_at = ? WHERE id = ?");
        $stmt->bind_param("ssi", $new_type, $now, $id);
        $stmt->execute();

        $data = get_contact($conn, $id);
        $data["ok"] = true;
        $data["message"] = "Contact type changed to " . $new_type . ".";
        send($data);
    }

    elseif ($action == "add_note") {
        must_be_logged_in();
        $id = (int)post("contact_id");
        $comment = post("comment");

        if ($comment == "") {
            send_errors(array("Write a note before saving."));
        }

        get_contact($conn, $id);

        $now = date("Y-m-d H:i:s");
        $my_id = (int)$_SESSION["user"]["id"];

        $stmt = $conn->prepare("INSERT INTO notes (contact_id, comment, created_by, created_at) VALUES (?, ?, ?, ?)");
        $stmt->bind_param("isis", $id, $comment, $my_id, $now);
        $stmt->execute();

        $stmt = $conn->prepare("UPDATE contacts SET updated_at = ? WHERE id = ?");
        $stmt->bind_param("si", $now, $id);
        $stmt->execute();

        $data = get_contact($conn, $id);
        $data["ok"] = true;
        $data["message"] = "Note added.";
        send($data);
    }

    else {
        send_errors(array("Unknown request."));
    }

} catch (Exception $e) {

    send_errors(array("Database error: " . $e->getMessage()));
}
