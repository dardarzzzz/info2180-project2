// app.js - the browser side of Dolphin CRM.
// It uses jQuery to talk to api.php (AJAX) and to change the page
// without reloading it.

var currentUser = null;      // the logged in user
var currentFilter = "all";   // which dashboard filter is selected

// ---------------------------------------------------------
// Helper functions
// ---------------------------------------------------------

// Make text safe to put inside HTML (stops script injection).
function esc(text) {
    if (text === null || text === undefined) {
        text = "";
    }
    return $("<div>").text(text).html();
}

// Turn "2026-12-17 14:30:00" into "December 17, 2026".
function formatDate(dateString, withTime) {
    var d = new Date(dateString.replace(" ", "T"));
    var result = d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    if (withTime) {
        result = result + " at " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    }
    return result;
}

// Build the HTML for a red (error) or green (success) message box.
function messageHtml(type, messages) {
    if (typeof messages === "string") {
        messages = [messages];
    }
    var html = '<div class="msg ' + type + '"><ul>';
    for (var i = 0; i < messages.length; i++) {
        html += "<li>" + esc(messages[i]) + "</li>";
    }
    html += "</ul></div>";
    return html;
}

// Show a message inside the element with id="message".
function showMessage(type, messages) {
    $("#message").html(messageHtml(type, messages));
}

// Send a request to api.php. "done" runs when the answer comes back.
function callApi(method, action, data, done) {
    $.ajax({
        url: "api.php?action=" + action,
        type: method,
        data: data,
        dataType: "json",
        success: function (response) {
            done(response);
        },
        error: function (xhr) {
            // Not logged in any more? Go back to the login page.
            if (xhr.status === 401 && action !== "login") {
                showLogin();
                return;
            }
            var response;
            try {
                response = JSON.parse(xhr.responseText);
            } catch (e) {
                response = { ok: false, errors: ["Server problem. Is Apache running and is the page opened from http://localhost ?"] };
            }
            done(response);
        }
    });
}

// ---------------------------------------------------------
// Login page
// ---------------------------------------------------------
function showLogin() {
    currentUser = null;
    $("#app").html(
        '<div class="login-wrap">' +
        "<h1>Login</h1>" +
        '<div id="message"></div>' +
        '<form id="login-form">' +
        '<input type="email" name="email" placeholder="Email address" aria-label="Email address">' +
        '<input type="password" name="password" placeholder="Password" aria-label="Password">' +
        '<button class="btn btn-block" type="submit">Login</button>' +
        "</form>" +
        '<p class="login-foot">Copyright © 2026 Dolphin CRM</p>' +
        "</div>"
    );
}

// When the login form is submitted
$(document).on("submit", "#login-form", function (event) {
    event.preventDefault();   // stops the page from reloading
    callApi("POST", "login", $(this).serialize(), function (response) {
        if (response.ok) {
            currentUser = response.user;
            showApp();
        } else {
            showMessage("error", response.errors);
        }
    });
});

// ---------------------------------------------------------
// Main layout (sidebar + content area)
// ---------------------------------------------------------
function showApp() {
    var html = '<div class="layout">' +
        '<aside class="sidebar"><nav>' +
        '<a href="#" id="link-home">Home</a>' +
        '<a href="#" id="link-new-contact">New Contact</a>';

    // Only admins see the Users link.
    if (currentUser.role === "Admin") {
        html += '<a href="#" id="link-users">Users</a>';
    }

    html += "<hr>" +
        '<button class="linkbtn" id="link-logout" type="button">Logout</button>' +
        "</nav></aside>" +
        '<main id="main"></main>' +
        "</div>";

    $("#app").html(html);
    showDashboard();
}

// Sidebar clicks
$(document).on("click", "#link-home", function (event) {
    event.preventDefault();
    showDashboard();
});
$(document).on("click", "#link-new-contact", function (event) {
    event.preventDefault();
    showNewContact();
});
$(document).on("click", "#link-users", function (event) {
    event.preventDefault();
    showUsers();
});
$(document).on("click", "#link-logout", function () {
    callApi("POST", "logout", {}, function () {
        showLogin();
    });
});

// ---------------------------------------------------------
// Dashboard (list of contacts)
// ---------------------------------------------------------
function showDashboard() {
    var filters = [
        ["all", "All"],
        ["sales", "Sales Leads"],
        ["support", "Support"],
        ["mine", "Assigned to me"]
    ];

    var html = '<div class="page-head"><h1>Dashboard</h1>' +
        '<a href="#" class="btn" id="add-contact-button">+ Add Contact</a></div>' +
        '<div class="card"><div class="filters"><strong>Filter By:</strong>';

    for (var i = 0; i < filters.length; i++) {
        var active = "";
        if (filters[i][0] === currentFilter) {
            active = "active";
        }
        html += '<button type="button" class="filter-btn ' + active + '" data-filter="' + filters[i][0] + '">' + filters[i][1] + "</button>";
    }

    html += '</div><div class="table-wrap" id="contact-table">Loading...</div></div>';
    $("#main").html(html);
    loadContacts();
}

// Get the contacts from the server and draw the table.
function loadContacts() {
    callApi("GET", "contacts", { filter: currentFilter }, function (response) {
        if (!response.ok) {
            $("#contact-table").html(messageHtml("error", response.errors));
            return;
        }

        var rows = "";
        for (var i = 0; i < response.contacts.length; i++) {
            var c = response.contacts[i];
            var badge = "support";
            if (c.type === "Sales Lead") {
                badge = "sales";
            }
            rows += "<tr>" +
                '<td class="strong"><a href="#" class="view-contact" data-id="' + c.id + '">' + esc(c.title) + ". " + esc(c.firstname) + " " + esc(c.lastname) + "</a></td>" +
                "<td>" + esc(c.email) + "</td>" +
                "<td>" + esc(c.company) + "</td>" +
                '<td><span class="badge ' + badge + '">' + esc(c.type) + "</span></td>" +
                '<td><a href="#" class="view-contact" data-id="' + c.id + '">View</a></td>' +
                "</tr>";
        }

        if (rows === "") {
            rows = '<tr><td colspan="5" class="empty">No contacts found.</td></tr>';
        }

        $("#contact-table").html(
            "<table><thead><tr><th>Name</th><th>Email</th><th>Company</th><th>Type</th><th></th></tr></thead>" +
            "<tbody>" + rows + "</tbody></table>"
        );
    });
}

// Clicking a filter button
$(document).on("click", ".filter-btn", function () {
    currentFilter = $(this).data("filter");
    $(".filter-btn").removeClass("active");
    $(this).addClass("active");
    loadContacts();
});

// "+ Add Contact" button
$(document).on("click", "#add-contact-button", function (event) {
    event.preventDefault();
    showNewContact();
});

// Clicking a contact's name or "View"
$(document).on("click", ".view-contact", function (event) {
    event.preventDefault();
    showContact($(this).data("id"), "");
});

// ---------------------------------------------------------
// New contact form
// ---------------------------------------------------------
function showNewContact() {
    // First get the list of users for the "Assigned To" dropdown.
    callApi("GET", "user_options", {}, function (response) {
        if (!response.ok) {
            $("#main").html(messageHtml("error", response.errors));
            return;
        }

        var titleOptions = "";
        var titles = ["Mr", "Mrs", "Ms", "Dr", "Prof"];
        for (var i = 0; i < titles.length; i++) {
            titleOptions += "<option>" + titles[i] + "</option>";
        }

        var userOptions = "";
        for (var j = 0; j < response.users.length; j++) {
            var u = response.users[j];
            var selected = "";
            if (u.id == currentUser.id) {
                selected = "selected";
            }
            userOptions += '<option value="' + u.id + '" ' + selected + ">" + esc(u.firstname) + " " + esc(u.lastname) + "</option>";
        }

        $("#main").html(
            '<div class="page-head"><h1>New Contact</h1></div>' +
            '<div id="message"></div>' +
            '<form id="contact-form" class="card">' +
            '<div class="card-body form-grid">' +
            '<div class="field full"><label for="title">Title</label><select id="title" name="title">' + titleOptions + "</select></div>" +
            '<div class="field"><label for="firstname">First Name</label><input id="firstname" name="firstname" placeholder="Jane"></div>' +
            '<div class="field"><label for="lastname">Last Name</label><input id="lastname" name="lastname" placeholder="Doe"></div>' +
            '<div class="field"><label for="email">Email</label><input id="email" name="email" type="email" placeholder="something@example.com"></div>' +
            '<div class="field"><label for="telephone">Telephone</label><input id="telephone" name="telephone"></div>' +
            '<div class="field"><label for="company">Company</label><input id="company" name="company"></div>' +
            '<div class="field"><label for="type">Type</label><select id="type" name="type"><option>Sales Lead</option><option>Support</option></select></div>' +
            '<div class="field"><label for="assigned_to">Assigned To</label><select id="assigned_to" name="assigned_to">' + userOptions + "</select></div>" +
            "</div>" +
            '<div class="card-foot"><button class="btn" type="submit">Save</button></div>' +
            "</form>"
        );
    });
}

// Saving a new contact
$(document).on("submit", "#contact-form", function (event) {
    event.preventDefault();
    var form = this;
    callApi("POST", "add_contact", $(form).serialize(), function (response) {
        if (response.ok) {
            form.reset();
            showMessage("success", response.message);
        } else {
            showMessage("error", response.errors);
        }
    });
});

// ---------------------------------------------------------
// Contact details page (with notes)
// ---------------------------------------------------------
function showContact(id, successMessage) {
    callApi("GET", "contact", { id: id }, function (response) {
        if (!response.ok) {
            $("#main").html(messageHtml("error", response.errors));
            return;
        }
        drawContact(response, successMessage);
    });
}

function drawContact(response, successMessage) {
    var c = response.contact;

    // The button text depends on the current type.
    var otherType = "Sales Lead";
    if (c.type === "Sales Lead") {
        otherType = "Support";
    }

    // Build the list of notes.
    var notesHtml = "";
    for (var i = 0; i < response.notes.length; i++) {
        var n = response.notes[i];
        notesHtml += '<div class="note">' +
            "<strong>" + esc(n.author) + "</strong>" +
            "<p>" + esc(n.comment) + "</p>" +
            "<time>" + formatDate(n.created_at, true) + "</time>" +
            "</div>";
    }
    if (notesHtml === "") {
        notesHtml = '<div class="note"><p class="muted">No notes yet.</p></div>';
    }

    var message = "";
    if (successMessage) {
        message = messageHtml("success", successMessage);
    }

    $("#main").html(
        '<div id="message">' + message + "</div>" +
        '<div class="contact-head">' +
        '<div class="contact-id">' +
        '<div class="avatar">' + esc(c.firstname.charAt(0)) + "</div>" +
        "<div><h1>" + esc(c.title) + ". " + esc(c.firstname) + " " + esc(c.lastname) + "</h1>" +
        "<small>Created on " + formatDate(c.created_at, false) + " by " + esc(c.created_by_name) + "</small>" +
        "<small>Updated on " + formatDate(c.updated_at, false) + "</small></div>" +
        "</div>" +
        '<div class="actions">' +
        '<button class="btn btn-green" id="assign-me" data-id="' + c.id + '" type="button">Assign to me</button>' +
        '<button class="btn btn-amber" id="switch-type" data-id="' + c.id + '" type="button">Switch to ' + otherType + "</button>" +
        "</div></div>" +

        '<div class="stack">' +
        '<div class="card card-body"><dl class="details">' +
        "<div><dt>Email</dt><dd>" + esc(c.email) + "</dd></div>" +
        "<div><dt>Telephone</dt><dd>" + esc(c.telephone) + "</dd></div>" +
        "<div><dt>Company</dt><dd>" + esc(c.company) + "</dd></div>" +
        "<div><dt>Assigned To</dt><dd>" + esc(c.assigned_to_name) + "</dd></div>" +
        "<div><dt>Type</dt><dd>" + esc(c.type) + "</dd></div>" +
        "</dl></div>" +

        '<div class="card">' +
        '<div class="notes-head"><h2>Notes</h2></div>' +
        notesHtml +
        '<form class="note-form" id="note-form">' +
        '<input type="hidden" name="contact_id" value="' + c.id + '">' +
        '<label for="comment">Add a note about ' + esc(c.firstname) + "</label>" +
        '<textarea id="comment" name="comment" placeholder="Enter details here"></textarea>' +
        '<div class="row"><button class="btn" type="submit">Add Note</button></div>' +
        "</form></div>" +
        "</div>"
    );
}

// "Assign to me" button
$(document).on("click", "#assign-me", function () {
    var id = $(this).data("id");
    callApi("POST", "assign", { id: id }, function (response) {
        if (response.ok) {
            drawContact(response, response.message);
        } else {
            showMessage("error", response.errors);
        }
    });
});

// "Switch to Support / Sales Lead" button
$(document).on("click", "#switch-type", function () {
    var id = $(this).data("id");
    callApi("POST", "switch_type", { id: id }, function (response) {
        if (response.ok) {
            drawContact(response, response.message);
        } else {
            showMessage("error", response.errors);
        }
    });
});

// Adding a note
$(document).on("submit", "#note-form", function (event) {
    event.preventDefault();
    callApi("POST", "add_note", $(this).serialize(), function (response) {
        if (response.ok) {
            drawContact(response, response.message);
        } else {
            showMessage("error", response.errors);
        }
    });
});

// ---------------------------------------------------------
// Users pages (Admin only)
// ---------------------------------------------------------
function showUsers() {
    callApi("GET", "users", {}, function (response) {
        if (!response.ok) {
            $("#main").html(messageHtml("error", response.errors));
            return;
        }

        var rows = "";
        for (var i = 0; i < response.users.length; i++) {
            var u = response.users[i];
            rows += "<tr>" +
                '<td class="strong">' + esc(u.firstname) + " " + esc(u.lastname) + "</td>" +
                "<td>" + esc(u.email) + "</td>" +
                "<td>" + esc(u.role) + "</td>" +
                "<td>" + formatDate(u.created_at, true) + "</td>" +
                "</tr>";
        }

        $("#main").html(
            '<div class="page-head"><h1>Users</h1>' +
            '<a href="#" class="btn" id="add-user-button">+ Add User</a></div>' +
            '<div class="card table-wrap"><table>' +
            "<thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Created</th></tr></thead>" +
            "<tbody>" + rows + "</tbody></table></div>"
        );
    });
}

$(document).on("click", "#add-user-button", function (event) {
    event.preventDefault();
    showNewUser();
});

function showNewUser() {
    $("#main").html(
        '<div class="page-head"><h1>New User</h1></div>' +
        '<div id="message"></div>' +
        '<form id="user-form" class="card">' +
        '<div class="card-body form-grid">' +
        '<div class="field"><label for="firstname">First Name</label><input id="firstname" name="firstname" placeholder="Jane"></div>' +
        '<div class="field"><label for="lastname">Last Name</label><input id="lastname" name="lastname" placeholder="Doe"></div>' +
        '<div class="field"><label for="email">Email</label><input id="email" name="email" type="email" placeholder="something@example.com"></div>' +
        '<div class="field"><label for="password">Password</label><input id="password" name="password" type="password">' +
        '<small class="muted">At least 8 characters with a number, a lowercase letter and a capital letter.</small></div>' +
        '<div class="field"><label for="role">Role</label><select id="role" name="role"><option>Member</option><option>Admin</option></select></div>' +
        "</div>" +
        '<div class="card-foot"><button class="btn" type="submit">Save</button></div>' +
        "</form>"
    );
}

$(document).on("submit", "#user-form", function (event) {
    event.preventDefault();
    var form = this;
    callApi("POST", "add_user", $(form).serialize(), function (response) {
        if (response.ok) {
            form.reset();
            showMessage("success", response.message);
        } else {
            showMessage("error", response.errors);
        }
    });
});

// ---------------------------------------------------------
// Start: check if someone is already logged in
// ---------------------------------------------------------
$(document).ready(function () {
    callApi("GET", "session", {}, function (response) {
        if (response.ok && response.user) {
            currentUser = response.user;
            showApp();
        } else {
            showLogin();
        }
    });
});
