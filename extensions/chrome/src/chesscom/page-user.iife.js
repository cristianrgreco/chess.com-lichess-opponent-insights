const username = window.context?.user?.username;

if (username) document.documentElement.dataset.caUsername = username;
