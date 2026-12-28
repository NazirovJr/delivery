// Counts, once per visit, how far people get on the way to an order. Only the step's name is sent: no user, phone or address.
export const VISIT_PAUSE_MS = 30 * 60 * 1000

const ROUTE_STEPS = {
  Restaurant: 'merchant',
  NewRestaurantDetailDesign: 'merchant',
  Cart: 'cart',
  CreateAccount: 'sign_in',
  Checkout: 'checkout'
}
export const routeStep = (name) => ROUTE_STEPS[name]

export function createFunnel(now = Date.now) {
  let sent = new Set()
  let lastAt = 0
  let send = () => {}

  const reach = (step) => {
    if (!step) return
    const at = now()
    if (at - lastAt > VISIT_PAUSE_MS) sent = new Set()
    lastAt = at
    if (sent.has(step)) return
    sent.add(step)
    send(step)
  }

  return {
    reach,
    connect: (sender) => { send = sender }
  }
}

const funnel = createFunnel()
export const reachStep = funnel.reach
export const connectFunnel = funnel.connect
