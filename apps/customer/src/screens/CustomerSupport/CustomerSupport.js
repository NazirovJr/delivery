import React, { useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { View, StatusBar, Platform, ScrollView, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import ThemeContext from '../../ui/ThemeContext/ThemeContext'
import { theme } from '../../utils/themeColors'
import Analytics from '../../utils/analytics'
import { useFocusEffect } from '@react-navigation/native'
import { useTranslation } from 'react-i18next'
import useNetworkStatus from '../../utils/useNetworkStatus'
import ErrorView from '../../components/ErrorView/ErrorView'
import UserContext from '../../context/User'
import { FlashMessage } from '../../ui/FlashMessage/FlashMessage'
import { useQuery } from '@apollo/client'
import { GET_USER_SUPPORT_TICKETS } from '../../apollo/queries'
import SupportTicketModal from '../../components/Help/SupportTicketModal'
import SupportChatModal from '../../components/Help/SupportChatModal'
import { AppBar, Button, Card, DText, Icon, PhotoSlot, Spinner, StatusPill, space, useDastras } from '../../ui/dastras'

const CustomerSupport = (props) => {
  const { t, i18n } = useTranslation()
  const themeContext = useContext(ThemeContext)
  const currentTheme = { isRTL: i18n.dir() === 'rtl', ...theme[themeContext.ThemeValue] }
  const { c, scheme } = useDastras()
  const insets = useSafeAreaInsets()
  const { isLoggedIn, profile } = useContext(UserContext)
  const [isTicketModalVisible, setIsTicketModalVisible] = useState(false)
  const [isChatModalVisible, setIsChatModalVisible] = useState(false)
  const [selectedTicket, setSelectedTicket] = useState(null)

  const {
    data: ticketsData,
    loading: ticketsLoading,
    refetch: refetchTickets
  } = useQuery(GET_USER_SUPPORT_TICKETS, {
    variables: {
      input: {
        userId: profile?._id,
        filters: {
          page: 1,
          limit: 10
        }
      }
    },
    skip: !isLoggedIn || !profile?._id,
    fetchPolicy: 'network-only',
    onError: () => {
      FlashMessage({
        message: t('tickets_fetch_error_message'),
        duration: 3000
      })
    }
  })

  const tickets = ticketsData?.getSingleUserSupportTickets?.tickets || []
  const sortedTickets = useMemo(
    () =>
      [...tickets].sort((a, b) => {
        const dateA = new Date(Number(a.updatedAt || a.createdAt || 0)).getTime()
        const dateB = new Date(Number(b.updatedAt || b.createdAt || 0)).getTime()
        return dateB - dateA
      }),
    [tickets]
  )
  const activeSupportTicket = useMemo(() => sortedTickets.find((ticket) => ['open', 'inProgress'].includes(ticket?.status)), [sortedTickets])

  const formatDate = (dateString) => {
    try {
      const date = new Date(Number(dateString))
      const locale = i18n.language === 'jp' ? 'ja' : i18n.language
      return date.toLocaleDateString(locale, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    } catch (error) {
      return ''
    }
  }

  const openSupportComposer = () => {
    if (!isLoggedIn) {
      FlashMessage({ message: t('loginRequired', 'Please login to contact support') })
      props?.navigation.navigate('Login')
      return
    }

    if (activeSupportTicket) {
      setSelectedTicket(activeSupportTicket)
      setIsChatModalVisible(true)
      FlashMessage({
        message: `${t('support_chat_title')}: ${t('in_progress_status_label')}`,
        duration: 2500
      })
      return
    }

    setIsTicketModalVisible(true)
  }

  const openChatForTicket = (ticket) => {
    setSelectedTicket(ticket)
    setIsChatModalVisible(true)
  }

  const handleTicketCreated = (ticket) => {
    if (!ticket) return
    refetchTickets?.()
    setSelectedTicket(ticket)
    setIsChatModalVisible(true)
  }

  const localizeTicketTitle = (title = '') => title.replace(/^Order Issue(?=\s*-)/, t('order_issue_title'))

  const localizeTicketDescription = (description = '') => description.replace(/^Order ID(?=:)/, t('order_id_label'))

  useFocusEffect(() => {
    if (Platform.OS === 'android') {
      StatusBar.setBackgroundColor(c.surface)
    }
    StatusBar.setBarStyle(scheme === 'dark' ? 'light-content' : 'dark-content')
  })

  useEffect(() => {
    async function Track() {
      try {
        await Analytics.track('NAVIGATE_TO_CUSTOMER_SUPPORT')
      } catch (err) {
        // ignore analytics failure
      }
    }
    Track()
  }, [])

  useLayoutEffect(() => {
    props?.navigation.setOptions({ headerShown: false })
  }, [props?.navigation])

  const { isConnected: connect } = useNetworkStatus()
  if (!connect) return <ErrorView refetchFunctions={[]} />

  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <AppBar title={t('CustomerSupport')} onBack={() => props.navigation.goBack()} backLabel={t('dsBack')} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[ds.body, { paddingBottom: Math.max(insets.bottom, space[4]) + space[4] }]}
      >
        <Card style={ds.helpCard}>
          <DText variant='h3'>{t('still_need_help_label', 'Still need help?')}</DText>
          <DText variant='body' color='inkMuted'>
            {t('support_team_available_message', 'Send a message to our support team and continue the conversation in-app.')}
          </DText>
          <Button variant='primary' size='lg' block icon='chat' label={t('chat_with_person_button', 'Chat with support')} onPress={openSupportComposer} />
        </Card>

        <View style={ds.sectionHead}>
          <DText variant='h2' style={{ flexShrink: 1 }}>{t('your_customer_support_tickets_label', 'Your Customer Support Tickets')}</DText>
        </View>

        {!isLoggedIn
          ? (
            <DText variant='body' color='inkMuted' style={ds.center}>
              {t('loginRequired', 'Please login to view your support chats.')}
            </DText>
            )
          : ticketsLoading
            ? (
              <View style={ds.center}><Spinner size='small' /></View>
              )
            : sortedTickets.length > 0
              ? (
                  sortedTickets.map((ticket) => {
                    const isClosed = ticket?.status === 'closed'
                    const isInProgress = ticket?.status === 'inProgress'
                    return (
                      <Card key={ticket._id} onPress={() => openChatForTicket(ticket)} style={ds.ticket}>
                        <View style={ds.ticketTop}>
                          <DText variant='bodyStrong' numberOfLines={1} style={{ flex: 1 }}>
                            {localizeTicketTitle(ticket.title)}
                          </DText>
                          <StatusPill
                            tone={isClosed ? 'neutral' : isInProgress ? 'blue' : 'saffron'}
                            label={isInProgress ? t('in_progress_status_label') : isClosed ? t('Closed') : t('Open')}
                          />
                        </View>
                        <DText variant='body' color='inkMuted' numberOfLines={2}>
                          {localizeTicketDescription(ticket.description)}
                        </DText>
                        <View style={ds.ticketTop}>
                          <DText variant='caption' color='inkMuted' style={{ flex: 1 }}>
                            {t('created_label', 'Created')} {formatDate(ticket.createdAt)}
                          </DText>
                          <Icon name='chevron-right' size={20} color={c.inkMuted} />
                        </View>
                      </Card>
                    )
                  })
                )
              : (
                <View style={ds.empty}>
                  <PhotoSlot icon='chat' tone='blue' ratio={1} rounded style={{ width: 72 }} />
                  <DText variant='bodyStrong'>{t('no_tickets_found_label', 'No support tickets yet')}</DText>
                  <DText variant='body' color='inkMuted' style={{ textAlign: 'center' }}>
                    {t('no_support_tickets_yet_message', 'Start a chat with support and your conversation will appear here.')}
                  </DText>
                </View>
                )}
      </ScrollView>

      <SupportTicketModal
        visible={isTicketModalVisible}
        currentTheme={currentTheme}
        onClose={() => setIsTicketModalVisible(false)}
        onCreated={handleTicketCreated}
        onOpenExistingTicket={(ticket) => {
          if (!ticket) return
          setSelectedTicket(ticket)
          setIsChatModalVisible(true)
        }}
        existingOpenTicket={activeSupportTicket}
        userName={profile?.name}
        userEmail={profile?.email}
      />

      <SupportChatModal
        visible={isChatModalVisible}
        currentTheme={currentTheme}
        ticket={selectedTicket}
        onClose={() => {
          setIsChatModalVisible(false)
          refetchTickets?.()
        }}
      />
    </View>
  )
}

const ds = StyleSheet.create({
  body: { padding: space[4], gap: space[3] },
  helpCard: { gap: space[3] },
  sectionHead: { marginTop: space[3] },
  ticket: { gap: space[2] },
  ticketTop: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  center: { alignItems: 'center', textAlign: 'center', paddingVertical: space[6] },
  empty: { alignItems: 'center', gap: space[2], paddingVertical: space[6] }
})

export default CustomerSupport
