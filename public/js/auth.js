/**
 * Authentication Page Logic (Login & Registration)
 */

document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(window.location.search);
  const destination = params.get('next') === 'intelligence' ? '/intelligence.html' + window.location.hash : '/dashboard';
  // Return to the requested workspace after authentication.
  if (apiClient.isAuthenticated()) {
    window.location.href = destination;
    return;
  }

  // Elements
  const tabLogin = document.getElementById('tabLogin');
  const tabRegister = document.getElementById('tabRegister');
  const formLogin = document.getElementById('formLogin');
  const formRegister = document.getElementById('formRegister');
  const authAlert = document.getElementById('authAlert');

  // Tab Switching
  tabLogin.addEventListener('click', () => {
    document.getElementById('authTitle').textContent = 'Welcome back';
    document.getElementById('authHint').textContent = 'Sign in to your assessment workspace.';
    tabLogin.classList.add('active');
    tabRegister.classList.remove('active');
    formLogin.style.display = 'block';
    formRegister.style.display = 'none';
    hideAlert();
  });

  tabRegister.addEventListener('click', () => {
    document.getElementById('authTitle').textContent = 'Create your account';
    document.getElementById('authHint').textContent = 'Set up an assessor profile for this installation.';
    tabRegister.classList.add('active');
    tabLogin.classList.remove('active');
    formRegister.style.display = 'block';
    formLogin.style.display = 'none';
    hideAlert();
  });

  // Alert Helpers
  function showAlert(message, type = 'error') {
    authAlert.textContent = message;
    authAlert.className = `alert alert-${type} show`;
  }

  function hideAlert() {
    authAlert.className = 'alert';
    authAlert.textContent = '';
  }

  // Login Form Submission
  formLogin.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert();

    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    const submitBtn = document.getElementById('loginSubmitBtn');

    if (!username || !password) {
      showAlert('Please enter both username and password.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Authenticating...';

    try {
      const response = await apiClient.auth.login(username, password);
      if (response.success && response.data) {
        apiClient.setToken(response.data.token);
        apiClient.setUser(response.data.user);
        showAlert('Login successful! Redirecting...', 'success');
        setTimeout(() => {
          window.location.href = destination;
        }, 600);
      }
    } catch (error) {
      showAlert(error.message || 'Login failed.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign in';
    }
  });

  // Registration Form Submission
  formRegister.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideAlert();

    const fullName = document.getElementById('regFullName').value.trim();
    const username = document.getElementById('regUsername').value.trim();
    const email = document.getElementById('regEmail').value.trim();
    const password = document.getElementById('regPassword').value;
    const submitBtn = document.getElementById('regSubmitBtn');

    if (!fullName || !username || !email || !password) {
      showAlert('All fields are required.');
      return;
    }

    if (password.length < 6) {
      showAlert('Password must be at least 6 characters.');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating Account...';

    try {
      const response = await apiClient.auth.register({
        full_name: fullName,
        username,
        email,
        password
      });

      if (response.success && response.data) {
        apiClient.setToken(response.data.token);
        apiClient.setUser(response.data.user);
        showAlert('Registration successful! Redirecting...', 'success');
        setTimeout(() => {
          window.location.href = destination;
        }, 600);
      }
    } catch (error) {
      showAlert(error.message || 'Registration failed.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Account';
    }
  });

});
