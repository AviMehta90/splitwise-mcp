const query = new URLSearchParams(location.search)
const code = query.get('code')
const error = query.get('error')
if ((code || error) && window.opener) {
  history.replaceState(null, '', location.pathname)
  window.opener.postMessage({type:'splitwise-google-return',code,error}, location.origin)
  window.close()
}
