// What to tell the person about a failed request: the server's own words, or why there are none
export const errorText = (error, t) => {
  const network = error?.networkError
  const fromServer = error?.graphQLErrors?.[0]?.message || network?.result?.errors?.[0]?.message
  if (fromServer) return fromServer
  return t(network && !network.statusCode ? 'networkError' : 'dsErrServer')
}
