'use strict';
(() => {
 const storageKey = 'tradewithrafay-license-v1';
 const form = document.getElementById('license-form');
 const input = document.getElementById('license-key');
 const error = document.getElementById('license-error');
 let unlocked = false;
 function unlock() {
  if (unlocked) return;
  unlocked = true;
  document.getElementById('license-screen').hidden = true;
  document.getElementById('dashboard').hidden = false;
  const script = document.createElement('script');
  script.src = 'script.js';
  document.body.appendChild(script);
 }
 form.addEventListener('submit', event => {
  event.preventDefault();
  if (input.value.trim() !== 'tradewithrafay') {
   error.textContent = 'Invalid license key. Please try again.';
   input.focus(); return;
  }
  try { localStorage.setItem(storageKey, 'activated'); } catch (_) {}
  input.value = '';
  unlock();
 });
 document.getElementById('license-logout').addEventListener('click', () => {
  try { localStorage.removeItem(storageKey); } catch (_) {}
  window.location.reload();
 });
 try { if (localStorage.getItem(storageKey) === 'activated') unlock(); } catch (_) {}
})();
