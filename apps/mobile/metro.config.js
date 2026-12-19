const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withUnistylesConfig } = require('react-native-unistyles/metro');

module.exports = withUnistylesConfig(getSentryExpoConfig(__dirname));
