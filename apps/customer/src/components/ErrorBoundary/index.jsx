// components/ErrorBoundary.js
import React, { Component } from 'react';
import { View, StyleSheet } from 'react-native';
import i18next from 'i18next';
import { Button, DText, colors, space } from '../../ui/dastras';
import { captureException } from '../../utils/crashReporter';
import { logger } from '@dastras/core'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, info) {
    logger.debug('ErrorBoundary caught an error', error);
    // Report the crash so production failures are visible to the team (QUAL-011).
    captureException(error, { componentStack: info?.componentStack });
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <DText variant='h2' align='center'>{i18next.t('dsCrashTitle')}</DText>
          <DText align='center' color='inkMuted'>{i18next.t('dsCrashText')}</DText>
          <Button variant='primary' size='lg' label={i18next.t('dsTryAgain')} onPress={this.handleReset} />
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: space[4],
    padding: space[6],
    backgroundColor: colors.light.surface,
  },
});
