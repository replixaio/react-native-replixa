import { useEffect, useState } from 'react';
import { Button, ScrollView, StyleSheet, Text } from 'react-native';
import {
  Replixa,
  type ReplixaEvent,
  type ReplixaPresentation,
} from 'react-native-replixa';

import { WEBSITE_ID } from './config';

export default function App() {
  const [unread, setUnread] = useState(0);
  const [log, setLog] = useState<string[]>([]);

  const write = (line: string) => setLog((lines) => [line, ...lines]);
  const run = (name: string, action: () => Promise<unknown>) => () => {
    action().then(
      (result) => write(`${name}: ${JSON.stringify(result ?? 'ok')}`),
      (error) => write(`${name}: ${error.code} ${error.message}`)
    );
  };

  useEffect(() => {
    const events = Replixa.addEventListener((event: ReplixaEvent) =>
      write(
        event.type === 'error'
          ? `error: ${event.error.code} ${event.error.message}`
          : `event: ${event.type}`
      )
    );
    const count = Replixa.addUnreadCountListener(setUnread);
    Replixa.configure(WEBSITE_ID, { logLevel: 'debug' }).catch((error) =>
      write(`configure: ${error.code} ${error.message}`)
    );
    return () => {
      events.remove();
      count.remove();
    };
  }, []);

  const open = (presentation: ReplixaPresentation) =>
    run(`open ${presentation}`, () => Replixa.openChat({ presentation }));

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text>Unread: {unread}</Text>
      <Button title="Open full screen" onPress={open('fullScreen')} />
      <Button title="Open as sheet" onPress={open('sheet')} />
      <Button title="Open as push" onPress={open('push')} />
      <Button
        title="Open sheet, close after 5 s"
        onPress={() => {
          open('sheet')();
          setTimeout(run('close', Replixa.closeChat), 5000);
        }}
      />
      <Button
        title="Identify (unverified)"
        onPress={run('identify', () =>
          Replixa.identify({
            userId: 'example-user',
            email: 'jane@example.com',
            name: 'Jane Example',
          })
        )}
      />
      <Button
        title="Set custom data"
        onPress={run('setCustomData', () =>
          Replixa.setCustomData({ plan: 'pro', seats: 3, trial: false })
        )}
      />
      <Button title="Reset (sign out)" onPress={run('reset', Replixa.reset)} />
      {log.map((line, index) => (
        <Text key={log.length - index}>{line}</Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { paddingTop: 80, paddingHorizontal: 24, gap: 12 },
});
