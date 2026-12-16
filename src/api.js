async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(path, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error('Unable to reach the API. Make sure the backend is running and try again.');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('json')) {
    throw new Error(
      `The API returned a non-JSON response (HTTP ${response.status}). Start the backend with "npm.cmd run api" and the frontend with "npm.cmd run dev".`,
    );
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('The API returned malformed JSON.');
  }

  if (!response.ok) {
    throw new Error(payload.error?.message || `Request failed with status ${response.status}`);
  }
  return payload;
}

export function getDashboard() {
  return request('/api/dashboard');
}

export function getSales(limit = 100) {
  return request(`/api/sales?limit=${limit}`);
}

export function createSale(sale) {
  return request('/api/sales', {
    method: 'POST',
    body: JSON.stringify(sale),
  });
}

export function getSetupStatus() {
  return request('/api/auth/setup-status');
}

export function getCurrentUser() {
  return request('/api/auth/me');
}

export function setupCeo(details) {
  return request('/api/auth/setup', { method: 'POST', body: JSON.stringify(details) });
}

export function login(credentials) {
  return request('/api/auth/login', { method: 'POST', body: JSON.stringify(credentials) });
}

export function logout() {
  return request('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) });
}

export function changePassword(passwords) {
  return request('/api/auth/change-password', { method: 'POST', body: JSON.stringify(passwords) });
}

export function getResource(resource) {
  return request(`/api/${resource}`);
}

export function createResource(resource, record) {
  return request(`/api/${resource}`, { method: 'POST', body: JSON.stringify(record) });
}

export function updateResource(resource, id, record) {
  return request(`/api/${resource}/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(record) });
}

export function deleteResource(resource, id) {
  return request(`/api/${resource}/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function getUsers() {
  return request('/api/users');
}

export function createUser(details) {
  return request('/api/users', { method: 'POST', body: JSON.stringify(details) });
}

export function updateStaffPermissions(id, permissions) {
  return request(`/api/users/${encodeURIComponent(id)}/permissions`, {
    method: 'PATCH',
    body: JSON.stringify({ permissions }),
  });
}

export function deactivateUser(id) {
  return request(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
