// Runs before the page is drawn, so a dark-mode user never sees a light flash.
;(function () {
  var choice = null
  try {
    choice = localStorage.getItem('theme')
  } catch (error) {
    // Storage is blocked: follow the device.
  }
  var dark = choice ? choice === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
})()
