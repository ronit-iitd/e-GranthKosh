import { initializeApp } from
    "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";


import {
    getAuth,
    signOut,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    GoogleAuthProvider,
    GithubAuthProvider,
    signInWithPopup,
    sendEmailVerification,
    sendPasswordResetEmail,
    onAuthStateChanged,
    EmailAuthProvider,
    linkWithCredential
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

// Firestore imports
import {
    getFirestore,
    doc,
    getDoc,
    setDoc,
    updateDoc,
    collection,
    getDocs,
    writeBatch,
    serverTimestamp,
    onSnapshot,
    query,
    orderBy,
    limit
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";


// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCu4Vd-V9iET_vD6YlpVOUgoqSm-sb1pdU",
  authDomain: "e-granthakosh.firebaseapp.com",
  projectId: "e-granthakosh",
  storageBucket: "e-granthakosh.firebasestorage.app",
  messagingSenderId: "422433044175",
  appId: "1:422433044175:web:527db982771cf79503a9ba",
  measurementId: "G-RBFVBLRYEV"
};


// connects your website to your Firebase project.

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

document.addEventListener('DOMContentLoaded',()=>{

// 1. update the footer year

 const year=document.getElementById('year');

 if(year)year.textContent=new Date().getFullYear();


// 2. Mobile navigation menu

 const nav = document.getElementById('mainNav');
const menu = document.getElementById('menu');

if (menu && nav) {
    menu.addEventListener('click', () => {
        const open = nav.classList.toggle('show');
        menu.setAttribute('aria-expanded', String(open));
    });
}




// 3. Page navigation

    function showPage(id, scroll = true) {
        document.querySelectorAll('.page').forEach(page => {
            page.classList.toggle('active', page.id === id);
        });

        if (nav) {
            nav.classList.remove('show');

            if (menu) {
                menu.setAttribute('aria-expanded', 'false');
            }
        }

        if (scroll) {
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        }
    }


// Handle links that switch pages

document.querySelectorAll('[data-page]').forEach(link => {

    link.addEventListener('click', event => {

        event.preventDefault();

        const id = link.dataset.page;
        window.location.hash = '#' + id;

    });

});


// =====================================
// ADMIN DASHBOARD VIEW SWITCHING
// =====================================

function showAdminView(view) {

    const overview = document.getElementById(
        'adminOverviewSection'
    );

    const applications = document.getElementById(
        'adminApplicationsSection'
    );

    const details = document.getElementById(
        'applicationDetailsPanel'
    );

    const notifications = document.getElementById(
        'adminNotificationsPanel'
    );

    const heading = document.querySelector(
        '#adminDashboard .dashboard-heading h1'
    );

    const description = document.querySelector(
        '#adminDashboard .admin-dashboard-heading-row > div:first-child > p:not(.eyebrow)'
    );

    const isOverview = view === 'overview';

    // Show the selected section
    if (overview) {
        overview.hidden = !isOverview;
    }

    if (applications) {
        applications.hidden = isOverview;
    }

    // Hide applicant details when switching views
    if (details) {
        details.hidden = true;
    }

    if (notifications) {
        notifications.hidden = true;
    }

    selectedApplication = null;

    // Update heading
    if (heading) {
        heading.textContent = isOverview
            ? 'Admin Dashboard'
            : 'Applications';
    }

    // Update description
    if (description) {
        description.textContent = isOverview
            ? 'Overview of applications and recent activity.'
            : 'Review and manage all e-GranthKosh registration applications.';
    }

    // Highlight the selected sidebar option
    document.querySelectorAll(
        '.dashboard-nav [data-admin-view]'
    ).forEach(link => {

        link.classList.toggle(
            'active',
            link.dataset.adminView === view
        );

    });

}


// Connect Dashboard and Applications navigation

document.querySelectorAll('[data-admin-view]').forEach(link => {

    link.addEventListener('click', event => {

        event.preventDefault();

        showAdminView(link.dataset.adminView);

    });

});

 // Match the displayed page to the URL

let currentUser = null;
let authReady = false;
let accessStatus = 'guest';
let currentApplication = null;
let currentAdminRole = null;
let selectedApplication = null;
let isEditingRejectedApplication = false;
let currentDisplayName = '';

// Admin dashboard real-time listeners
let unsubscribeApplications = null;
let unsubscribeAdminLogs = null;


// Check the user's access level in Firestore
async function getUserAccess(user) {
    try {

        // 1. Check whether the user is an active administrator
        const adminRef = doc(db, 'admins', user.uid);
        const adminSnapshot = await getDoc(adminRef);

        if (adminSnapshot.exists()) {
            const adminData = adminSnapshot.data();

            if (adminData.active === true) {
    return {
        status: 'admin',
        application: null,
        role: adminData.role || 'admin'
    };
}

            return {
                status: 'inactive-admin',
                application: null
            };
        }

        // 2. Check whether the user has an approved profile
        const userRef = doc(db, 'users', user.uid);
        const userSnapshot = await getDoc(userRef);

        if (userSnapshot.exists()) {
            const userData = userSnapshot.data();

            if (userData.approved === true) {
                return {
                    status: 'approved',
                    application: null,
                    profile: userData
                };
            }

            return {
                status: 'profile-review-required',
                application: null
            };
        }

        // 3. Check whether the user has submitted an application
        const applicationRef = doc(db, 'applications', user.uid);
        const applicationSnapshot = await getDoc(applicationRef);

        if (applicationSnapshot.exists()) {
            const application = applicationSnapshot.data();

            if (
                application.status === 'pending' ||
                application.status === 'rejected' ||
                application.status === 'approved'
            ) {
                return {
                    status: application.status === 'approved'
                        ? 'awaiting-profile'
                        : application.status,
                    application: application
                };
            }

            return {
                status: 'review-required',
                application: application
            };
        }

        // 4. No application or approved profile exists
        return {
            status: 'new',
            application: null
        };

    } catch (error) {
        console.error('Access check failed:', error);

        return {
            status: 'error',
            application: null
        };
    }
}

function sync() {

    if (!authReady) return;

    const requestedPage = location.hash.slice(1) || 'home';

    let targetPage = requestedPage;


// 1. Admin Password Recovery page
if (requestedPage === 'adminPasswordReset') {

    targetPage = 'adminPasswordReset';

}

// 2. Admin Login must be accessible independently
else if (requestedPage === 'adminLogin') {

    if (currentUser && accessStatus === 'admin') {
        targetPage = 'adminDashboard';
    } else {
        targetPage = 'adminLogin';
    }

}


    // 2. Logged-out visitors
    else if (!currentUser) {

        if (
            requestedPage === 'dashboard' ||
            requestedPage === 'applicationStatus' ||
            requestedPage === 'adminDashboard' ||
            requestedPage === 'admin'
        ) {

            targetPage = 'login';

        }

        // Public pages
        if (
            ![
                'home',
                'login',
                'register',
                'emailVerified',
                'adminLogin',
                'adminPasswordReset',
                'forgotPassword'
            ].includes(targetPage)
        ) {

            targetPage = 'home';

        }

    }


    // 3. Active administrators
    else if (accessStatus === 'admin') {

        targetPage = 'adminDashboard';

    }


// 4. Approved researchers
else if (accessStatus === 'approved') {

    const researcherPages = [
        'dashboard',
        'bengaliCollection',
        'odiaCollection'
    ];

    targetPage = researcherPages.includes(requestedPage)
        ? requestedPage
        : 'dashboard';

}


    // 5. New applicants
    else if (accessStatus === 'new') {

        targetPage = 'register';

    }


// 6. Rejected applicants
else if (accessStatus === 'rejected') {

    targetPage = (
        isEditingRejectedApplication &&
        requestedPage === 'register'
    )
        ? 'register'
        : 'applicationStatus';

}


// 7. Resubmitted applications
else if (
    accessStatus === 'pending' &&
    currentApplication &&
    currentApplication.reviewedAt &&
    currentApplication.rejectionReason
) {

    targetPage = 'applicationResubmitted';

}


// 8. Pending and other applicants
else if (
    accessStatus === 'pending' ||
    accessStatus === 'inactive-admin' ||
    accessStatus === 'review-required' ||
    accessStatus === 'profile-review-required' ||
    accessStatus === 'awaiting-profile' ||
    accessStatus === 'error'
) {

    targetPage = 'applicationStatus';

}


    // 7. Unexpected access status
    else {

        targetPage = 'home';

    }


    // Check whether the destination exists
    if (!document.getElementById(targetPage)) {

        targetPage = 'home';

    }


    // Update URL
    if (location.hash !== '#' + targetPage) {

        history.replaceState(
            null,
            '',
            '#' + targetPage
        );

    }


    // Display the selected page
    showPage(targetPage, false);

}


window.addEventListener('hashchange', sync);
sync();




// Google and GitHub sign-in


document.querySelectorAll('[data-provider]').forEach(button => {

    button.addEventListener('click', async () => {

        const providerName = button.dataset.provider;

        let provider;

        if (providerName === 'Google') {
            provider = new GoogleAuthProvider();

        } else if (providerName === 'GitHub') {
            provider = new GithubAuthProvider();

        } else {
            return;
        }


        try {

            await signInWithPopup(auth, provider);

            // The onAuthStateChanged listener will now:
            // 1. Check the user's Firestore record.
            // 2. Identify their approval status.
            // 3. Display the appropriate page.

        } catch (error) {

            console.error('Sign-in failed:', error);

            alert('Sign-in failed: ' + error.message);

        }

    });

});

    // 5. Show or hide password fields


 document.querySelectorAll('[data-toggle]').forEach(button => {
    button.addEventListener('click', () => {
        const input = document.getElementById(button.dataset.toggle);

        if (input) {
            input.type =
                input.type === 'password' ? 'text' : 'password';

            button.textContent =
                input.type === 'password' ? 'Show' : 'Hide';
        }
    });
});




 // 6. Email and password login

const login = document.getElementById('loginForm');

if (login) {
    login.addEventListener('submit', async event => {
        event.preventDefault();

        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        const message = document.getElementById('loginMessage');

        message.textContent = 'Logging in...';

        try {
            const userCredential = await signInWithEmailAndPassword(
                auth,
                email,
                password
            );

          await userCredential.user.reload();

if (!userCredential.user.emailVerified) {
    await signOut(auth);

    message.textContent =
        'Please verify your email before logging in. Check your inbox.';

    return;
}
            message.textContent = 'Login successful!';
            window.location.hash = '#dashboard';

        } catch (error) {
            console.error('Login failed:', error);

            if (error.code === 'auth/invalid-credential') {
                message.textContent =
                    'Incorrect email or password. Please try again.';
            } else {
                message.textContent =
                    'Login failed: ' + error.message;
            }
        }
    });
}



// Prepare registration form according to authentication method

function prepareRegistrationForm(user) {

    const googleStep = document.getElementById(
        'googleRegistrationStep'
    );

    const formContainer = document.getElementById(
        'registrationFormContainer'
    );

    const nameField = document.getElementById('appName');

    const emailField = document.getElementById('appEmail');

    const passwordFields = document.getElementById(
        'googlePasswordSetupFields'
    );

    const passwordField = document.getElementById('appPassword');

    const confirmPasswordField = document.getElementById(
        'confirmPassword'
    );


    if (!user) return;


    // Populate the user's account information
    if (nameField) {
        nameField.value = user.displayName || '';
    }

    if (emailField) {
        emailField.value = user.email || '';
    }


    // Check whether email/password authentication is already linked
    const hasPasswordProvider = user.providerData.some(item =>
        item.providerId === 'password'
    );


    // Show password setup only when the account has no password
    if (passwordFields) {

        passwordFields.hidden = hasPasswordProvider;

    }


    // Update password field requirements
    if (passwordField) {

        passwordField.required = !hasPasswordProvider;
        passwordField.disabled = hasPasswordProvider;

    }

    if (confirmPasswordField) {

        confirmPasswordField.required = !hasPasswordProvider;
        confirmPasswordField.disabled = hasPasswordProvider;

    }


    // Show the registration form
    if (googleStep) {
        googleStep.hidden = true;
    }

    if (formContainer) {
        formContainer.hidden = false;
    }

}
// Display the user's application status

function renderApplicationStatus(status, application = null) {

    const title = document.getElementById(
        'applicationStatusTitle'
    );

    const message = document.getElementById(
        'applicationStatusMessage'
    );

    const badge = document.getElementById(
        'applicationStatusBadge'
    );

    const rejectionContainer = document.getElementById(
        'rejectionReasonContainer'
    );

    const rejectionReason = document.getElementById(
        'rejectionReason'
    );


    if (
        !title ||
        !message ||
        !badge ||
        !rejectionContainer ||
        !rejectionReason
    ) {
        return;
    }


    // Hide the rejection information by default
    rejectionContainer.hidden = true;
    rejectionReason.textContent = '';

    const editButton = document.getElementById(
    'editRejectedApplicationButton'
);

if (editButton) {
    editButton.hidden = status !== 'rejected';
}


    switch (status) {

        case 'pending':

            title.textContent = 'Application under review';

            message.textContent =
                'Thank you for registering with e-GranthKosh. ' +
                'Your application has been received and is awaiting administrative approval.';

            badge.textContent = 'Pending Review';

            break;


        case 'rejected':

            title.textContent = 'Application not approved';

            message.textContent =
                'Your registration application has not been approved. ' +
                'Please review the information provided below.';

            badge.textContent = 'Not Approved';

            if (application && application.rejectionReason) {

                rejectionReason.textContent =
                    application.rejectionReason;

                rejectionContainer.hidden = false;

            }

            break;


        case 'inactive-admin':

            title.textContent = 'Administrator access inactive';

            message.textContent =
                'Your administrator account is currently inactive. ' +
                'Please contact the system administrator.';

            badge.textContent = 'Inactive';

            break;


        case 'awaiting-profile':

            title.textContent = 'Approval recorded';

            message.textContent =
                'Your application has been marked as approved, ' +
                'but your user profile is not yet available. ' +
                'Please contact the administrator.';

            badge.textContent = 'Profile Setup Pending';

            break;


        case 'profile-review-required':
        case 'review-required':

            title.textContent = 'Account verification required';

            message.textContent =
                'We could not confirm your account status. ' +
                'Please contact the administrator for assistance.';

            badge.textContent = 'Verification Required';

            break;


        case 'error':

            title.textContent = 'Unable to verify your access';

            message.textContent =
                'We could not check your application status. ' +
                'Please refresh the page and try again.';

            badge.textContent = 'Check Failed';

            break;


        default:

            title.textContent = 'Registration status';

            message.textContent =
                'Please contact the administrator for information about your account.';

            badge.textContent = 'Under Review';

    }

}

// Show the Edit and Resubmit button only for rejected applications

const editRejectedApplicationButton = document.getElementById(
    'editRejectedApplicationButton'
);

if (editRejectedApplicationButton) {

    editRejectedApplicationButton.hidden = true;

}


// Connect Edit and Resubmit button

if (editRejectedApplicationButton) {

    editRejectedApplicationButton.addEventListener('click', () => {

        if (!currentUser || !currentApplication) {
            return;
        }

        // Enable rejected application editing
        isEditingRejectedApplication = true;

        // Open the existing registration form
        prepareRegistrationForm(currentUser);

        // Restore previously submitted information
        document.getElementById('appName').value =
            currentApplication.name || '';

        document.getElementById('appEmail').value =
            currentApplication.email || '';

        document.getElementById('institution').value =
            currentApplication.institution || '';

        document.getElementById('department').value =
            currentApplication.department || '';

        document.getElementById('country').value =
            currentApplication.country || '';

        document.getElementById('cityPlace').value =
            currentApplication.cityPlace || '';

        document.getElementById('designation').value =
            currentApplication.designation || '';

        document.getElementById('researchInterests').value =
            currentApplication.researchInterests || '';

        document.getElementById('usagePurpose').value =
            currentApplication.purpose || '';

        // Ask the applicant to confirm the information again
        document.getElementById('terms').checked = false;

        // Change the submission button label
        document.getElementById(
            'submitApplicationButton'
        ).textContent = 'Resubmit Application →';

        // Clear previous messages
        document.getElementById(
            'registerMessage'
        ).textContent = '';

        // Open the registration page
        window.location.hash = '#register';

    });

}

// Email and password registration

const emailRegistrationForm = document.getElementById(
    'emailRegistrationForm'
);

if (emailRegistrationForm) {

    emailRegistrationForm.addEventListener('submit', async event => {

        event.preventDefault();

        const email = document.getElementById(
            'emailRegisterEmail'
        ).value.trim();

        const password = document.getElementById(
            'emailRegisterPassword'
        ).value;

        const confirmPassword = document.getElementById(
            'emailRegisterConfirmPassword'
        ).value;

        const message = document.getElementById(
            'emailRegistrationMessage'
        );

        const submitButton = document.getElementById(
            'emailRegistrationButton'
        );


        // Check password length
        if (password.length < 8) {

            message.textContent =
                'Password must contain at least 8 characters.';

            return;
        }


        // Check whether passwords match
        if (password !== confirmPassword) {

            message.textContent =
                'The passwords do not match.';

            return;
        }


        submitButton.disabled = true;

        message.textContent = 'Creating your account...';


        try {

            // Create Firebase Authentication account
            const userCredential =
                await createUserWithEmailAndPassword(
                    auth,
                    email,
                    password
                );


            // Send email verification link
await sendEmailVerification(userCredential.user);


// Sign out until the email has been verified
await signOut(auth);


// Clear the registration form
emailRegistrationForm.reset();


// Hide the email registration form
emailRegistrationForm.hidden = true;


// Hide the Google registration button while showing verification
const googleRegisterButton = document.getElementById(
    'googleRegisterButton'
);

if (googleRegisterButton) {
    googleRegisterButton.hidden = true;
}


// Display the verification notice
const verificationNotice = document.getElementById(
    'emailVerificationNotice'
);

const verificationNoticeMessage = document.getElementById(
    'emailVerificationNoticeMessage'
);


if (verificationNoticeMessage) {

    verificationNoticeMessage.textContent =
        'A verification link has been sent to ' +
        email +
        '. Please open your inbox and click the link to verify your email address.';

}

if (verificationNotice) {
    verificationNotice.hidden = false;
}


        } catch (error) {

            console.error('Email registration failed:', error);

            if (error.code === 'auth/email-already-in-use') {

                message.textContent =
                    'This email is already registered. Please log in instead.';

            } else if (error.code === 'auth/invalid-email') {

                message.textContent =
                    'Please enter a valid email address.';

            } else if (error.code === 'auth/weak-password') {

                message.textContent =
                    'Your password is too weak. Please choose a stronger password.';

            } else {

                message.textContent =
                    'Registration failed: ' + error.message;

            }

        } finally {

            submitButton.disabled = false;

        }

    });

}


// Handle registration application submission

const reg = document.getElementById('registerForm');

if (reg) {

    reg.addEventListener('submit', async event => {

        event.preventDefault();

        const message = document.getElementById('registerMessage');

        const submitButton = document.getElementById(
            'submitApplicationButton'
        );

        const user = auth.currentUser;

        if (!user) {

            message.textContent =
                'Please log in before submitting your application.';

            return;
        }


        submitButton.disabled = true;

        message.textContent = 'Checking your account...';


        try {

            // Refresh authentication information
            await user.reload();

            const currentAuthUser = auth.currentUser;


// Check email verification before final submission

const emailVerificationConfirmation = document.getElementById(
    'emailVerificationConfirmation'
);

const emailVerifiedCheckbox = document.getElementById(
    'emailVerifiedConfirmationCheckbox'
);


// Firebase must confirm that the email is verified
if (!currentAuthUser.emailVerified) {

    if (emailVerificationConfirmation) {
        emailVerificationConfirmation.hidden = false;
    }

        submitButton.textContent = 'Final Submit Registration →';

    message.textContent = emailVerifiedCheckbox?.checked
        ? 'Email verification has not yet been confirmed by Firebase. Please click the verification link and try again.'
        : 'Please verify your email through the link sent to your inbox, then tick the confirmation checkbox.';

    return;
}


// Require the applicant's confirmation checkbox
if (
    emailVerificationConfirmation &&
    !emailVerificationConfirmation.hidden &&
    !emailVerifiedCheckbox?.checked
) {

    message.textContent =
        'Please confirm that you have verified your email address.';

    return;
}

            // Refresh the Firebase authentication token
await currentAuthUser.getIdToken(true);



            


            // Check whether this account already has a password
            const hasPasswordProvider =
                currentAuthUser.providerData.some(item =>
                    item.providerId === 'password'
                );


            // Collect academic registration information
            const name = document.getElementById('appName').value.trim();

            const institution = document.getElementById(
                'institution'
            ).value.trim();

            const department = document.getElementById(
                'department'
            ).value.trim();

            const country = document.getElementById(
    'country'
).value;

const cityPlace = document.getElementById(
    'cityPlace'
).value.trim();

        

            const designation = document.getElementById(
                'designation'
            ).value;

            const researchInterests = document.getElementById(
                'researchInterests'
            ).value.trim();

            const purpose = document.getElementById(
                'usagePurpose'
            ).value.trim();

            const terms = document.getElementById('terms');


            // Validate academic information
            if (
    !name ||
    !institution ||
    !department ||
    !country ||
    !designation ||
    !researchInterests ||
    !purpose
) {

                message.textContent =
                    'Please complete all required fields.';

                return;
            }


            if (!terms.checked) {

                message.textContent =
                    'Please accept the registration notice before submitting.';

                return;
            }


            // Collect password only when the account does not have one
            if (!hasPasswordProvider) {

                const password = document.getElementById(
                    'appPassword'
                ).value;

                const confirmPassword = document.getElementById(
                    'confirmPassword'
                ).value;


                if (password.length < 8) {

                    message.textContent =
                        'Password must contain at least 8 characters.';

                    return;
                }


                if (password !== confirmPassword) {

                    message.textContent =
                        'The passwords do not match.';

                    return;
                }


                // Link password authentication to the existing account
                const emailCredential = EmailAuthProvider.credential(
                    currentAuthUser.email,
                    password
                );

               const linkedCredential = await linkWithCredential(
    currentAuthUser,
    emailCredential
);

// Send a fresh email verification link
await sendEmailVerification(linkedCredential.user);

// Hide password setup fields after successful linking
const passwordFields = document.getElementById(
    'googlePasswordSetupFields'
);

if (passwordFields) {
    passwordFields.hidden = true;
}

// Disable password fields after linking
const passwordInput = document.getElementById('appPassword');
const confirmPasswordInput = document.getElementById('confirmPassword');

if (passwordInput) {
    passwordInput.required = false;
    passwordInput.disabled = true;
}

if (confirmPasswordInput) {
    confirmPasswordInput.required = false;
    confirmPasswordInput.disabled = true;
}

// Show email verification confirmation
const verificationConfirmation = document.getElementById(
    'emailVerificationConfirmation'
);

const verificationCheckbox = document.getElementById(
    'emailVerifiedConfirmationCheckbox'
);

if (verificationConfirmation) {
    verificationConfirmation.hidden = false;
}

if (verificationCheckbox) {
    verificationCheckbox.checked = false;
}

// Change the button label
submitButton.textContent = 'Final Submit Registration →';

message.textContent =
    'Your password has been linked. A verification email has been sent. Please verify your email, return here, tick the confirmation checkbox, and submit your registration.';

return;

            }

            


// Check Firestore access before submitting
const latestAccess = await getUserAccess(currentAuthUser);

// Allow either a first-time application or an explicit resubmission
const isResubmission =
    latestAccess.status === 'rejected' &&
    isEditingRejectedApplication;

if (
    latestAccess.status !== 'new' &&
    !isResubmission
) {

    accessStatus = latestAccess.status;
    currentApplication = latestAccess.application;

    message.textContent =
        'An application or profile already exists for this account.';

    sync();

    return;
}


            // Prepare the application information
           const applicationData = {

    uid: currentAuthUser.uid,
    name: name,
    email: currentAuthUser.email,

    institution: institution,
    department: department,

    country: country,
cityPlace: cityPlace,


    designation: designation,
    researchInterests: researchInterests,
    purpose: purpose,

    status: 'pending',
    submittedAt: serverTimestamp()

};


// Save the application and activity log together
const applicationRef = doc(
    db,
    'applications',
    currentAuthUser.uid
);

const batch = writeBatch(db);

// Update an existing rejected application
if (isResubmission) {

    batch.update(applicationRef, applicationData);

} else {

    // Create a new application
    batch.set(applicationRef, applicationData);

}


// Create an activity record
const logRef = doc(collection(db, 'adminLogs'));

batch.set(logRef, {

    action: isResubmission
        ? 'application_resubmitted'
        : 'application_submitted',

    applicationId: currentAuthUser.uid,

    applicantName: name,
    applicantEmail: currentAuthUser.email,

    performedBy: currentAuthUser.uid,
    performedByEmail: currentAuthUser.email,
    performedByRole: 'applicant',

    timestamp: serverTimestamp()

});


// Save both operations together
await batch.commit();


// Reset edit mode after successful resubmission
if (isResubmission) {
    isEditingRejectedApplication = false;
}


// Update the current session
accessStatus = 'pending';

// Preserve previous rejection information for resubmission
currentApplication = {
    ...(isResubmission ? latestAccess.application : {}),
    ...applicationData,
    status: 'pending'
};


// Display the appropriate success message
message.textContent = isResubmission
    ? 'Your revised application has been submitted successfully.'
    : 'Your application has been submitted successfully.';


// Navigate to the appropriate confirmation page
window.location.hash = isResubmission
    ? '#applicationResubmitted'
    : '#applicationStatus';

sync();


        } catch (error) {

            console.error('Application submission failed:', {
    code: error.code,
    message: error.message,
    name: error.name
}, error);

            message.textContent =
                'Could not submit your application: ' + error.message;

        } finally {

            submitButton.disabled = false;

        }

    });

}

// Administrator login authentication

const adminLoginForm = document.getElementById('adminLoginForm');

if (adminLoginForm) {

    adminLoginForm.addEventListener('submit', async event => {

        event.preventDefault();

        const email = document.getElementById(
            'adminEmail'
        ).value.trim();

        const password = document.getElementById(
            'adminPassword'
        ).value;

        const message = document.getElementById(
            'adminLoginMessage'
        );

        const loginButton = document.getElementById(
            'adminLoginButton'
        );


        loginButton.disabled = true;

        message.textContent = 'Verifying administrator credentials...';


        try {

            // Sign in using Firebase Authentication
            const userCredential = await signInWithEmailAndPassword(
                auth,
                email,
                password
            );

            const user = userCredential.user;

            await user.reload();


            // Administrator email must be verified
            if (!auth.currentUser.emailVerified) {

                await signOut(auth);

                message.textContent =
                    'Please verify your administrator email before signing in.';

                return;
            }


            // Check the administrator record in Firestore
            const access = await getUserAccess(auth.currentUser);


            // Reject accounts that are not active administrators
            if (access.status !== 'admin') {

                await signOut(auth);

                message.textContent =
                    'Access denied. This account is not an authorised administrator.';

                return;
            }


// Set the administrator session
currentUser = auth.currentUser;

accessStatus = 'admin';

currentAdminRole = access.role || 'admin';

currentApplication = null;

authReady = true;


            message.textContent =
                'Administrator authentication successful.';


            // Navigate to Admin Dashboard
            window.location.hash = '#adminDashboard';

            sync();


        } catch (error) {

            console.error('Administrator login failed:', error);

            if (
                error.code === 'auth/invalid-credential' ||
                error.code === 'auth/user-not-found' ||
                error.code === 'auth/wrong-password'
            ) {

                message.textContent =
                    'Incorrect administrator email or password.';

            } else {

                message.textContent =
                    'Administrator login failed: ' + error.message;

            }

        } finally {

            loginButton.disabled = false;

        }

    });

}

// Admin Password Recovery Form

const adminPasswordResetForm = document.getElementById(
    'adminPasswordResetForm'
);

if (adminPasswordResetForm) {

    adminPasswordResetForm.addEventListener('submit', async (event) => {

        event.preventDefault();

        const email = document.getElementById(
            'resetAdminEmail'
        ).value.trim();

        const message = document.getElementById(
            'adminPasswordResetMessage'
        );

        const button = document.getElementById(
            'adminPasswordResetButton'
        );

        if (!email) {
            message.textContent = 'Please enter your email address.';
            return;
        }

        button.disabled = true;

        message.textContent = 'Sending password-reset link...';

        try {

            await sendPasswordResetEmail(auth, email);

            message.textContent =
                'If an account exists for this email, a password-reset link has been sent. Please check your inbox and spam folder.';

        } catch (error) {

            console.error('Password recovery failed:', error);

            if (error.code === 'auth/invalid-email') {

                message.textContent =
                    'Please enter a valid email address.';

            } else if (error.code === 'auth/too-many-requests') {

                message.textContent =
                    'Too many requests. Please try again later.';

            } else {

                message.textContent =
                    'Unable to send the reset link. Please try again.';

            }

        } finally {

            button.disabled = false;

        }

    });

}
// Format Firestore timestamps in Indian Standard Time
function formatFirestoreDate(value) {

    if (!value) {
        return 'Not available';
    }

    let date;

    if (typeof value.toDate === 'function') {
        date = value.toDate();
    } else if (value instanceof Date) {
        date = value;
    } else if (typeof value.seconds === 'number') {
        date = new Date(value.seconds * 1000);
    } else {
        return 'Not available';
    }

    if (Number.isNaN(date.getTime())) {
        return 'Not available';
    }

    return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    }).format(date) + ' IST';

}

// Display the full details of a selected applicant
function showApplicationDetails(application) {

    selectedApplication = application;

    const setText = (id, value) => {
        const element = document.getElementById(id);

        if (element) {
            element.textContent = value || 'Not provided';
        }
    };

    setText('detailName', application.name);
    setText('detailEmail', application.email);
    setText('detailInstitution', application.institution);
    setText('detailCountry', application.country);
    setText('detailCityPlace', application.cityPlace);
    setText('detailDepartment', application.department);
    setText('detailDesignation', application.designation);
    setText('detailResearchInterests', application.researchInterests);
    setText('detailPurpose', application.purpose);

    setText(
        'detailStatus',
        application.status
            ? application.status.charAt(0).toUpperCase() +
              application.status.slice(1)
            : 'Not available'
    );

    setText(
        'detailSubmittedAt',
        formatFirestoreDate(application.submittedAt)
    );

    setText(
        'detailReviewedBy',
        application.reviewedBy || 'Not reviewed'
    );

    setText(
        'detailReviewedAt',
        formatFirestoreDate(application.reviewedAt)
    );

    // Display rejection reason only when applicable
    const rejectionContainer = document.getElementById(
        'detailRejectionReasonContainer'
    );

    const rejectionReason = document.getElementById(
        'detailRejectionReason'
    );

    if (rejectionContainer && rejectionReason) {

        const hasReason =
            application.status === 'rejected' &&
            Boolean(application.rejectionReason);

        rejectionContainer.hidden = !hasReason;

        rejectionReason.textContent =
            hasReason ? application.rejectionReason : '';
    }

    // Show approval and rejection actions only for pending applications
    const reviewActions = document.getElementById(
        'pendingReviewActions'
    );

    if (reviewActions) {
        reviewActions.hidden = application.status !== 'pending';
    }

    // Show delete action only to the Super Administrator
    const superAdminActions = document.getElementById(
        'superAdminActions'
    );

    if (superAdminActions) {
        superAdminActions.hidden =
            currentAdminRole !== 'super_admin';
    }

    // Switch from applicant list to applicant details
    document.getElementById(
        'adminApplicationsSection'
    ).hidden = true;

    document.getElementById(
        'applicationDetailsPanel'
    ).hidden = false;

}

// Return from applicant details to the application list
const closeDetailsButton = document.getElementById(
    'closeApplicationDetails'
);

if (closeDetailsButton) {
    closeDetailsButton.addEventListener('click', () => {

        selectedApplication = null;

        document.getElementById(
            'applicationDetailsPanel'
        ).hidden = true;

        document.getElementById(
            'adminApplicationsSection'
        ).hidden = false;

    });
}


// Approve the selected application
const approveApplicationButton = document.getElementById(
    'approveApplicationButton'
);

if (approveApplicationButton) {

    approveApplicationButton.addEventListener('click', async () => {

        if (!selectedApplication) return;

        const confirmed = window.confirm(
            'Are you sure you want to approve this application?'
        );

        if (!confirmed) return;

        approveApplicationButton.disabled = true;

        try {
            await reviewApplication(selectedApplication, 'approved');
        } finally {
            approveApplicationButton.disabled = false;
        }

    });

}


// Reject the selected application
const rejectApplicationButton = document.getElementById(
    'rejectApplicationButton'
);

if (rejectApplicationButton) {

    rejectApplicationButton.addEventListener('click', async () => {

        if (!selectedApplication) return;

        rejectApplicationButton.disabled = true;

        try {
            await reviewApplication(selectedApplication, 'rejected');
        } finally {
            rejectApplicationButton.disabled = false;
        }

    });

}


// Approve or reject a registration application

async function reviewApplication(application, decision) {

    // Verify administrator access
    if (!currentUser || accessStatus !== 'admin') {

        alert('Unauthorised administrative action.');

        return;
    }


    if (!['approved', 'rejected'].includes(decision)) {
        return;
    }


    // Ask for a rejection reason
    let rejectionReason = '';

    if (decision === 'rejected') {

        const reason = window.prompt(
            'Please provide a reason for rejecting this application:'
        );

        if (reason === null) return;

        rejectionReason = reason.trim();

        if (!rejectionReason) {

            alert('Please provide a rejection reason.');

            return;
        }

    }


    try {

        // Recheck administrator permission
        const adminCheck = await getUserAccess(auth.currentUser);

        if (adminCheck.status !== 'admin') {
            throw new Error('Administrator permission could not be verified.');
        }


        // Retrieve the latest application record
        const applicationRef = doc(
            db,
            'applications',
            application.uid
        );

        const applicationSnapshot = await getDoc(applicationRef);

        if (!applicationSnapshot.exists()) {
            throw new Error('Application not found.');
        }

        const latestApplication = applicationSnapshot.data();

        if (latestApplication.status !== 'pending') {
            throw new Error('This application has already been reviewed.');
        }


        // Create a Firestore batch
        const batch = writeBatch(db);


        // Prepare review information
        const reviewData = {

            status: decision,

            reviewedBy: currentUser.uid,

            reviewedAt: serverTimestamp()

        };


        if (decision === 'rejected') {
            reviewData.rejectionReason = rejectionReason;
        }


        // Update the application
        batch.update(applicationRef, reviewData);


        // Create an approved user profile
        if (decision === 'approved') {

            const userRef = doc(
                db,
                'users',
                application.uid
            );

            const userProfile = {

                uid: application.uid,

                name: latestApplication.name,

                email: latestApplication.email,

                institution: latestApplication.institution,

                country: latestApplication.country,

                cityPlace: latestApplication.cityPlace,

                department: latestApplication.department,

                designation: latestApplication.designation,

                researchInterests: latestApplication.researchInterests,

                purpose: latestApplication.purpose,

                approved: true,

                approvedBy: currentUser.uid,

                approvedAt: serverTimestamp(),

                createdAt: serverTimestamp()

            };

            batch.set(userRef, userProfile);

        }


        // Record the administrative action
        const logRef = doc(collection(db, 'adminLogs'));

        batch.set(logRef, {

            action: decision,

            applicationId: application.uid,

            applicantEmail: latestApplication.email,

            applicantName: latestApplication.name,

            performedBy: currentUser.uid,

            performedByEmail: currentUser.email,

            rejectionReason: rejectionReason,

            timestamp: serverTimestamp()

        });


        // Commit all database changes together
        await batch.commit();


        alert(
            decision === 'approved'
                ? 'Application approved successfully!'
                : 'Application rejected successfully!'
        );


        // Refresh dashboard information
        await loadAdminDashboard();


    } catch (error) {

        console.error('Application review failed:', error);

        alert(
            'Could not process the application: ' + error.message
        );

    }

}

// Delete an application — Super Administrator only
async function deleteApplication(application) {

    if (
        !currentUser ||
        accessStatus !== 'admin' ||
        currentAdminRole !== 'super_admin'
    ) {
        alert('Only the Super Administrator can delete applications.');
        return;
    }

    const confirmed = window.confirm(
        'Are you sure you want to permanently delete the application of ' +
        (application.name || application.email) +
        '?\n\nOnly the application record will be deleted. The Firebase Authentication account and any approved user profile will remain unchanged.'
    );

    if (!confirmed) return;

    try {

        // Verify the administrator's role again
        const adminAccess = await getUserAccess(auth.currentUser);

        if (
            adminAccess.status !== 'admin' ||
            adminAccess.role !== 'super_admin'
        ) {
            throw new Error('Super Administrator permission could not be verified.');
        }

        // Retrieve the latest application record
        const applicationRef = doc(
            db,
            'applications',
            application.id
        );

        const applicationSnapshot = await getDoc(applicationRef);

        if (!applicationSnapshot.exists()) {
            throw new Error('This application no longer exists.');
        }

        const latestApplication = applicationSnapshot.data();

        // Delete the application and record the action together
        const batch = writeBatch(db);

        batch.delete(applicationRef);

        const logRef = doc(collection(db, 'adminLogs'));

        batch.set(logRef, {
            action: 'delete_application',
            applicationId: application.id,
            applicantName: latestApplication.name || '',
            applicantEmail: latestApplication.email || '',
            performedBy: currentUser.uid,
            performedByEmail: currentUser.email,
            timestamp: serverTimestamp()
        });

        await batch.commit();

        selectedApplication = null;

        alert('Application deleted successfully.');

        await loadAdminDashboard();

    } catch (error) {

        console.error('Application deletion failed:', error);

        alert('Could not delete application: ' + error.message);

    }

}


// Connect the Delete Application button
const deleteApplicationButton = document.getElementById(
    'deleteApplicationButton'
);

if (deleteApplicationButton) {

    deleteApplicationButton.addEventListener('click', async () => {

        if (!selectedApplication) return;

        deleteApplicationButton.disabled = true;

        try {
            await deleteApplication(selectedApplication);
        } finally {
            deleteApplicationButton.disabled = false;
        }

    });

}


// Load the Admin Dashboard using real-time Firestore updates

async function loadAdminDashboard() {

    const applicationsMessage = document.getElementById(
        'adminApplicationsMessage'
    );

    const applicationsList = document.getElementById(
        'applicationsList'
    );

    const notificationButton = document.getElementById(
        'adminNotificationButton'
    );

    const notificationCount = document.getElementById(
        'adminNotificationCount'
    );

    const notificationsPanel = document.getElementById(
        'adminNotificationsPanel'
    );

    const notificationsList = document.getElementById(
        'adminNotificationsList'
    );

    const totalCount = document.getElementById(
        'totalApplicationsCount'
    );

    const pendingCount = document.getElementById(
        'pendingApplicationsCount'
    );

    const approvedCount = document.getElementById(
        'approvedApplicationsCount'
    );

    const rejectedCount = document.getElementById(
        'rejectedApplicationsCount'
    );

    const applicationsSection = document.getElementById(
        'adminApplicationsSection'
    );

    const detailsPanel = document.getElementById(
        'applicationDetailsPanel'
    );

    if (!applicationsList) return;


    // Stop an existing listener before creating another one
    if (unsubscribeApplications) {
        unsubscribeApplications();
    }


    // Return to the applicant list
    if (applicationsSection) {
        applicationsSection.hidden = false;
    }

    if (detailsPanel) {
        detailsPanel.hidden = true;
    }

    selectedApplication = null;


    // Toggle the pending applications notification panel
    if (notificationButton && notificationsPanel) {

        notificationButton.onclick = () => {
            notificationsPanel.hidden =
                !notificationsPanel.hidden;
        };

    }


    // Convert Firestore timestamps to milliseconds
    function getTimestampMillis(value) {

        if (value && typeof value.toMillis === 'function') {
            return value.toMillis();
        }

        if (value && typeof value.toDate === 'function') {
            return value.toDate().getTime();
        }

        if (value && typeof value.seconds === 'number') {
            return value.seconds * 1000;
        }

        if (value instanceof Date) {
            return value.getTime();
        }

        return 0;
    }


    // Render the applicant records
    function renderApplications(applications) {

        applicationsList.replaceChildren();

        if (applications.length === 0) {

            applicationsMessage.textContent =
                'No applications have been submitted yet.';

            return;
        }

        applicationsMessage.textContent =
            applications.length + ' application(s) found.';


        applications.forEach((application, index) => {

            const record = document.createElement('article');
            record.className = 'application-record';

            const summary = document.createElement('button');
            summary.type = 'button';
            summary.className = 'application-record-summary';

            const number = document.createElement('span');
            number.className = 'application-record-number';
            number.textContent = String(index + 1).padStart(2, '0');

            const name = document.createElement('span');
            name.className = 'application-record-name';
            name.textContent = application.name || 'Name not provided';

            const email = document.createElement('span');
            email.className = 'application-record-email';
            email.textContent = application.email || 'Email not provided';

            const submitted = document.createElement('span');
            submitted.className = 'application-record-date';
            submitted.textContent = formatFirestoreDate(
                application.submittedAt
            );

            const status = document.createElement('span');

            const statusValue = (
                application.status || 'unknown'
            ).toLowerCase();

            const validStatuses = [
                'pending',
                'approved',
                'rejected'
            ];

            status.className =
                'application-record-status status-' +
                (
                    validStatuses.includes(statusValue)
                        ? statusValue
                        : 'unknown'
                );

            status.textContent =
                statusValue.charAt(0).toUpperCase() +
                statusValue.slice(1);

            summary.append(
                number,
                name,
                email,
                submitted,
                status
            );

            summary.addEventListener('click', () => {
                showApplicationDetails(application);
            });

            record.appendChild(summary);
            applicationsList.appendChild(record);

        });

    }


    // Render all pending application notifications
    function renderNotifications(applications) {

        if (!notificationsList) return;

        notificationsList.replaceChildren();

        const pendingApplications = applications.filter(
            application => application.status === 'pending'
        );

        if (notificationCount) {
            notificationCount.textContent =
                pendingApplications.length;
        }

        if (pendingApplications.length === 0) {

            const emptyMessage = document.createElement('p');

            emptyMessage.textContent =
                'There are no applications awaiting review.';

            notificationsList.appendChild(emptyMessage);

            return;
        }


        pendingApplications.forEach(application => {

            const item = document.createElement('article');
            item.className = 'admin-notification-item';

            const title = document.createElement('p');

            const isResubmission = Boolean(
                application.reviewedAt ||
                application.rejectionReason
            );

            title.textContent =
                (isResubmission
                    ? 'Resubmitted application: '
                    : 'New application: ') +
                (application.name || 'Name not provided');

            const email = document.createElement('small');

            email.textContent =
                application.email || 'Email not provided';

            const date = document.createElement('small');

            date.textContent =
                'Submitted: ' +
                formatFirestoreDate(application.submittedAt);

            const viewButton = document.createElement('button');

            viewButton.type = 'button';
            viewButton.className = 'btn small';
            viewButton.textContent = 'View application';

            viewButton.addEventListener('click', () => {

                if (notificationsPanel) {
                    notificationsPanel.hidden = true;
                }

                showApplicationDetails(application);

            });

            item.append(
                title,
                email,
                document.createElement('br'),
                date,
                document.createElement('br'),
                viewButton
            );

            notificationsList.appendChild(item);

        });

    }


    // Listen for live application changes
    applicationsMessage.textContent = 'Loading applications...';

    unsubscribeApplications = onSnapshot(
        collection(db, 'applications'),

        snapshot => {

            const applications = snapshot.docs.map(
                documentSnapshot => ({
                    id: documentSnapshot.id,
                    ...documentSnapshot.data()
                })
            );


            // Show newest applications first
            applications.sort((a, b) =>
                getTimestampMillis(b.submittedAt) -
                getTimestampMillis(a.submittedAt)
            );


            // Update overview cards
            const pending = applications.filter(
                app => app.status === 'pending'
            ).length;

            const approved = applications.filter(
                app => app.status === 'approved'
            ).length;

            const rejected = applications.filter(
                app => app.status === 'rejected'
            ).length;

            if (totalCount) {
                totalCount.textContent = applications.length;
            }

            if (pendingCount) {
                pendingCount.textContent = pending;
            }

            if (approvedCount) {
                approvedCount.textContent = approved;
            }

            if (rejectedCount) {
                rejectedCount.textContent = rejected;
            }


            // Update applicant list and notification panel
            renderApplications(applications);
            renderNotifications(applications);

        },

        error => {

            console.error(
                'Real-time application listener failed:',
                error
            );

            applicationsMessage.textContent =
                'Could not load live applications. Please check Firestore permissions.';

        }

    );


// =====================================
// REAL-TIME ADMIN ACTIVITY HISTORY
// =====================================

const activityList = document.getElementById(
    'adminActivityList'
);

// Stop the previous activity listener
if (unsubscribeAdminLogs) {
    unsubscribeAdminLogs();
}

if (activityList) {

    activityList.textContent = 'Loading recent activity...';

    // Retrieve the 20 most recent administrative activities
    const activityQuery = query(
        collection(db, 'adminLogs'),
        orderBy('timestamp', 'desc'),
        limit(20)
    );

    // Listen for activity changes in real time
    unsubscribeAdminLogs = onSnapshot(
        activityQuery,

        snapshot => {

            activityList.replaceChildren();

            if (snapshot.empty) {

                const emptyMessage = document.createElement('p');

                emptyMessage.textContent =
                    'No administrative activity has been recorded yet.';

                activityList.appendChild(emptyMessage);

                return;
            }

            snapshot.forEach(documentSnapshot => {

                const activity = documentSnapshot.data();

                const item = document.createElement('article');
                item.className = 'admin-activity-item';

                // Identify the activity
                const actionLabels = {
                    approved: 'Application approved',
                    rejected: 'Application rejected',
                    delete_application: 'Application deleted',
                    application_submitted: 'New application received',
                    application_resubmitted: 'Application resubmitted'
                };

                const actionText =
                    actionLabels[activity.action] ||
                    String(activity.action || 'Activity recorded')
                        .replaceAll('_', ' ');

                // Applicant information
                const title = document.createElement('p');

                title.textContent =
                    actionText + ' — ' +
                    (activity.applicantName || 'Applicant');

                // Activity metadata
                const metadata = document.createElement('small');

                const email = activity.applicantEmail || '';
                const administrator =
                    activity.performedByEmail || 'Administrator';

                metadata.textContent =
                    email +
                    ' | By: ' + administrator +
                    ' | ' + formatFirestoreDate(activity.timestamp);

                item.appendChild(title);
                item.appendChild(metadata);

                // Display rejection reason when applicable
                if (
                    activity.action === 'rejected' &&
                    activity.rejectionReason
                ) {

                    const reason = document.createElement('p');

                    reason.textContent =
                        'Rejection reason: ' + activity.rejectionReason;

                    item.appendChild(reason);
                }

                activityList.appendChild(item);

            });

        },

        error => {

            console.error(
                'Admin activity listener failed:',
                error
            );

            activityList.textContent =
                'Unable to load activity history. Please check Firestore permissions.';

        }
    );
}
}
// Check the current authentication status and Firestore access
onAuthStateChanged(auth, async (user) => {

    // Prevent page navigation while access is being checked
authReady = false;

currentUser = null;
accessStatus = 'guest';
currentAdminRole = null;
currentApplication = null;


    // Refresh the user's authentication information
    if (user) {

        try {
            await user.reload();
            user = auth.currentUser;

        } catch (error) {
            console.error('Could not refresh user:', error);
        }

    }


    // Check whether the user has a Google or GitHub login
    const isSocialUser = user && user.providerData.some(item =>
        item.providerId === 'google.com' ||
        item.providerId === 'github.com'
    );


    // Require email verification for non-social accounts
    if (user && !user.emailVerified && !isSocialUser) {

        await signOut(auth);

        user = null;

    }


    // Check the user's Firestore access
    if (user) {

    currentUser = user;

const access = await getUserAccess(user);

accessStatus = access.status;
currentAdminRole = access.role || null;
currentApplication = access.application;
currentDisplayName =
    access.profile?.name ||
    access.application?.name ||
    user.displayName ||
    'Researcher';

}


// Hide the public footer for administrators
document.body.classList.toggle(
    'admin-view',
    accessStatus === 'admin'
);
// Display the correct registration or application screen

const googleStep = document.getElementById(
    'googleRegistrationStep'
);

const formContainer = document.getElementById(
    'registrationFormContainer'
);


// Logged-out visitors should see the Google sign-in option
if (!user) {

    if (googleStep) {
        googleStep.hidden = false;
    }

    if (formContainer) {
        formContainer.hidden = true;
    }

}


// New users should complete the registration form
else if (accessStatus === 'new') {

    prepareRegistrationForm(user);

}


// Applicants should see their application status
else if (
    [
        'pending',
        'rejected',
        'inactive-admin',
        'awaiting-profile',
        'review-required',
        'profile-review-required',
        'error'
    ].includes(accessStatus)
) {

    renderApplicationStatus(
        accessStatus,
        currentApplication
    );

}


    // Authentication and access checks are complete
    authReady = true;


    // Determine which navigation links should be visible
    const adminLoginLink = document.getElementById('adminLoginLink');
    const homeLink = document.getElementById('homeLink');
    const dashboardLink = document.getElementById('dashboardLink');

    const loginLink = document.querySelector(
        '#mainNav [data-page="login"]'
    );

    const registerLink = document.querySelector(
        '#mainNav [data-page="register"]'
    );

    const nav = document.getElementById('mainNav');


    const canAccessDashboard =
        currentUser &&
        (
            accessStatus === 'admin' ||
            accessStatus === 'approved'
        );


    // Update navigation visibility
    if (homeLink) {
        homeLink.style.display = currentUser ? 'none' : '';
    }

    if (dashboardLink) {
        dashboardLink.style.display = canAccessDashboard ? '' : 'none';
    }

    if (loginLink) {
        loginLink.style.display = currentUser ? 'none' : '';
    }

    if (registerLink) {
        registerLink.style.display = currentUser ? 'none' : '';
    }
    if (adminLoginLink) {
    adminLoginLink.style.display = currentUser ? 'none' : '';
}


    // Remove any existing account controls
    document.getElementById('accountNav')?.remove();
    document.getElementById('logoutButton')?.remove();


    // Add account information and logout button
    if (currentUser && nav) {

        const account = document.createElement('span');

        account.id = 'accountNav';

        account.textContent = accessStatus === 'admin'
    ? 'Hello, Administrator'
    : 'Hello, ' + currentDisplayName;


        const logout = document.createElement('button');

        logout.id = 'logoutButton';
        logout.type = 'button';
        logout.textContent = accessStatus === 'admin'
    ? 'Admin Logout'
    : 'Log out';


        logout.addEventListener('click', async () => {

            try {

                await signOut(auth);

                window.location.hash = '#home';

            } catch (error) {

                console.error('Logout failed:', error);

            }

        });


        nav.append(account, logout);

    }


    // Display the appropriate page
    sync();

    // Load dashboard data for active administrators
if (currentUser && accessStatus === 'admin') {

    await loadAdminDashboard();

}

});

// Admin Dashboard Logout
const adminLogoutButton = document.getElementById(
    'adminLogoutButton'
);

if (adminLogoutButton) {

    adminLogoutButton.addEventListener('click', async () => {

        try {

            await signOut(auth);

            window.location.hash = '#home';

        } catch (error) {

            console.error('Admin logout failed:', error);

            alert('Could not sign out. Please try again.');

        }

    });

}

// Sign out from the application-status page

const logoutStatusButton = document.getElementById(
    'logoutStatusButton'
);

if (logoutStatusButton) {

    logoutStatusButton.addEventListener('click', async () => {

        try {

            await signOut(auth);

            window.location.hash = '#home';

        } catch (error) {

            console.error('Sign out failed:', error);

            alert('Could not sign out. Please try again.');

        }

    });

}



// Password Recovery

// Navigate to the Forgot Password page

const forgot = document.getElementById('forgot');

if (forgot) {
    forgot.addEventListener('click', event => {
        event.preventDefault();

        window.location.hash = '#forgotPassword';
    });
}

// Handle Forgot Password Form

const forgotPasswordForm = document.getElementById(
    'forgotPasswordForm'
);

if (forgotPasswordForm) {

    forgotPasswordForm.addEventListener('submit', async event => {

        event.preventDefault();

        const email = document.getElementById(
            'resetEmail'
        ).value.trim();

        const message = document.getElementById(
            'forgotPasswordMessage'
        );

        const button = document.getElementById(
            'sendResetLinkButton'
        );

        if (!email) {
            message.textContent =
                'Please enter your registered email address.';
            return;
        }

        button.disabled = true;

        message.textContent =
            'Sending password-reset link...';

        try {

            await sendPasswordResetEmail(auth, email);

            message.textContent =
                'If an account exists with this email, a password-reset link has been sent. Please check your inbox and spam folder.';

        } catch (error) {

            console.error('Password reset failed:', error);

            if (error.code === 'auth/invalid-email') {

                message.textContent =
                    'Please enter a valid email address.';

            } else if (error.code === 'auth/too-many-requests') {

                message.textContent =
                    'Too many requests. Please try again later.';

            } else {

                message.textContent =
                    'Unable to send the reset link. Please try again.';

            }

        } finally {

            button.disabled = false;

        }

    });

}


 // 9. Search form placeholder
const searchForm = document.getElementById('searchForm');

if (searchForm) {
    searchForm.addEventListener('submit', event => {
        event.preventDefault();

        const query = document.getElementById('query').value.trim();
        const message = document.getElementById('searchMessage');

        message.textContent = query
            ? 'You searched for “' + query +
              '”. Live Wikisource search will be connected later.'
            : 'Enter a title, author, or subject to try the search field.';
    });
}

});