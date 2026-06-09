import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, FontWeight, BorderRadius } from '../../src/lib/constants';
import { usePRs } from '../../src/hooks/usePRs';
import { PRRow } from '../../src/components/PRRow';
import type { PRCategoryKey } from '../../src/types';

const CATEGORY_TITLES: Record<PRCategoryKey, string> = {
  running:  'Running PRs',
  station:  'Station PRs',
  strength: 'Strength PRs',
};

const VALID_CATEGORIES: PRCategoryKey[] = ['running', 'station', 'strength'];

function isPRCategory(s: string | undefined): s is PRCategoryKey {
  return s === 'running' || s === 'station' || s === 'strength';
}

export default function PRCategoryScreen() {
  const params = useLocalSearchParams<{ name: string }>();
  const categoryKey = isPRCategory(params.name) ? params.name : null;
  const { library, loading, error } = usePRs();

  const category = useMemo(() => {
    if (!library || !categoryKey) return null;
    return library.categories.find((c) => c.category === categoryKey) ?? null;
  }, [library, categoryKey]);

  const headerTitle = categoryKey ? CATEGORY_TITLES[categoryKey] : 'PRs';

  if (!categoryKey || !VALID_CATEGORIES.includes(categoryKey as PRCategoryKey)) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <Stack.Screen options={{ headerShown: false }} />
        <CategoryHeader title="PRs" />
        <View style={styles.centerState}>
          <Text style={styles.errorText}>Unknown category</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <CategoryHeader
        title={headerTitle}
        onAdd={() =>
          router.push({ pathname: '/add-pr', params: { category: categoryKey } })
        }
      />

      {loading && !library ? (
        <View style={styles.centerState}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.centerState}>
          <Ionicons name="alert-circle-outline" size={32} color={Colors.error} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : !category || category.definitions.length === 0 ? (
        <View style={styles.centerState}>
          <Text style={styles.emptyText}>No PRs in this category.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          {category.definitions.map((def) => (
            <PRRow
              key={def.slug}
              definition={def}
              onPress={() => router.push({ pathname: '/pr-detail/[slug]', params: { slug: def.slug } })}
            />
          ))}
          <View style={{ height: Spacing.xl }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function CategoryHeader({
  title,
  onAdd,
}: {
  title: string;
  onAdd?: () => void;
}) {
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={() => router.back()} style={styles.headerBtn}>
        <Ionicons name="chevron-back" size={24} color={Colors.text} />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1}>
        {title}
      </Text>
      {onAdd ? (
        <TouchableOpacity onPress={onAdd} style={styles.headerBtn} activeOpacity={0.7}>
          <Ionicons name="add" size={26} color={Colors.primary} />
        </TouchableOpacity>
      ) : (
        <View style={styles.headerBtn} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    color: Colors.text,
    fontSize: FontSize.heading,
    fontWeight: FontWeight.bold,
    letterSpacing: -0.2,
  },
  scroll: {
    padding: Spacing.md,
  },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.lg, gap: Spacing.sm },
  emptyText: { color: Colors.textSecondary, fontSize: FontSize.body },
  errorText: { color: Colors.error, fontSize: FontSize.body },
});
