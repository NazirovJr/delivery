import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useQuery } from '@apollo/client'
import { useNavigation } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import { fmtDate } from '@dastras/core'
import { GET_USER_SUPPORT_TICKETS } from '../../apollo/queries'
import OrdersContext from '../../context/Orders'
import UserContext from '../../context/User'
import { errorText } from '../../utils/errorText'
import { repeatsTitle, ticketText, ticketTitle } from '../../utils/supportTicket'
import NavRow from '../Profile/NavRow'
import SupportTicketModal from './SupportTicketModal'
import SupportChatModal from './SupportChatModal'
import { Button, Card, DText, Icon, StatusPill, space, useDastras } from '../../ui/dastras'

const isOpenTicket = (ticket) => ['open', 'inProgress'].includes(ticket?.status)
const changedAt = (ticket) => new Date(ticket.updatedAt || ticket.createdAt || 0).getTime()

// "Write to us" and the person's earlier questions; `order` is the one help was opened from
export default function MyQuestions({ order }) {
  const { t } = useTranslation()
  const { c } = useDastras()
  const navigation = useNavigation()
  const { isLoggedIn, profile } = useContext(UserContext)
  const { orders } = useContext(OrdersContext)
  const [formOpen, setFormOpen] = useState(false)
  const [ticket, setTicket] = useState(null)
  const [wantsToWrite, setWantsToWrite] = useState(false)

  const { data, error, refetch } = useQuery(GET_USER_SUPPORT_TICKETS, {
    variables: { input: { userId: profile?._id, filters: { page: 1, limit: 10 } } },
    skip: !isLoggedIn || !profile?._id,
    fetchPolicy: 'cache-and-network'
  })
  const tickets = useMemo(
    () => [...(data?.getSingleUserSupportTickets?.tickets ?? [])].sort((a, b) => changedAt(b) - changedAt(a)),
    [data]
  )

  const write = () => {
    if (!isLoggedIn) {
      setWantsToWrite(true)
      navigation.navigate('PhoneNumber', { signIn: true })
      return
    }
    // One conversation about one order: a second question about it goes to the same chat
    const current = tickets.find((item) => isOpenTicket(item) && (!order || item.orderId === order.orderId || item.orderId === order._id))
    if (current) setTicket(current)
    else setFormOpen(true)
  }

  // Back from sign-in: go on with what the person was about to do
  useEffect(() => {
    if (!isLoggedIn || !wantsToWrite) return
    setWantsToWrite(false)
    setFormOpen(true)
  }, [isLoggedIn, wantsToWrite])

  const onCreated = useCallback((created) => {
    refetch()
    if (created) setTicket(created)
  }, [refetch])

  return (
    <View style={ds.box}>
      <Button variant='primary' size='lg' block icon='chat' label={t('chat_with_person_button')} onPress={write} />
      {isLoggedIn && <NavRow icon='document' title={t('cmpMine')} onPress={() => navigation.navigate('MyComplaints')} />}

      {error && !tickets.length ? <DText variant='body' color='inkMuted'>{errorText(error, t)}</DText> : null}
      {tickets.length > 0 && <DText variant='h3' style={ds.title}>{t('your_customer_support_tickets_label')}</DText>}
      {tickets.map((item) => (
        <Card key={item._id} onPress={() => setTicket(item)} style={ds.ticket}>
          <View style={ds.row}>
            <DText variant='bodyStrong' numberOfLines={2} style={{ flex: 1 }}>{ticketTitle(item.title, t)}</DText>
            <StatusPill
              tone={item.status === 'closed' ? 'neutral' : item.status === 'inProgress' ? 'blue' : 'saffron'}
              label={t(item.status === 'closed' ? 'Closed' : item.status === 'inProgress' ? 'in_progress_status_label' : 'Open')}
            />
          </View>
          {!repeatsTitle(item) && <DText variant='body' color='inkMuted' numberOfLines={2}>{ticketText(item.description)}</DText>}
          <View style={ds.row}>
            <DText variant='caption' color='inkMuted' style={{ flex: 1 }}>{fmtDate(item.createdAt)}</DText>
            <Icon name='chevron-right' size={20} color={c.inkMuted} />
          </View>
        </Card>
      ))}

      <SupportTicketModal visible={formOpen} onClose={() => setFormOpen(false)} onCreated={onCreated} order={order} orders={orders} />
      <SupportChatModal
        visible={!!ticket}
        ticket={ticket}
        onClose={() => {
          setTicket(null)
          refetch()
        }}
      />
    </View>
  )
}

const ds = StyleSheet.create({
  box: { gap: space[2] },
  title: { marginTop: space[4] },
  ticket: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] }
})
