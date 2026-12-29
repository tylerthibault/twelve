import type { Remote } from './Online'
import React, {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react'
import {
  Pressable,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import Svg, { Path } from 'react-native-svg'
import type { Command, Scope, Plan, Note, Kind, User } from './domain'

export const C = {
  paper: '#F5ECD7',
  card: '#FFFDF7',
  ink: '#1E3047',
  rust: '#B84A32',
  olive: '#4E5D35',
  gold: '#D49F35',
  line: '#B5AE9B',
  sub: '#495568',
  white: '#FFFFFF',
  sand: '#EBDFC3',
}
export const tabs = ['Today', 'Journey', 'Journal', 'Us'] as const
export type Tab = (typeof tabs)[number]
export type Screen =
  | Tab
  | 'Profile'
  | 'Connect'
  | 'Start'
  | 'Month'
  | 'Ideas'
  | 'Plan'
  | 'Checklist'
  | 'Move'
  | 'Reveal'
  | 'History'
  | 'Feedback'
  | 'Capture'
  | 'Memory'
  | 'Account'
  | 'Actions'
  | 'Partner'
export type Route = {
  screen: Screen
  slot?: number
  id?: string
  note?: Note
  idea?: boolean
  title?: string
  kind?: Kind
  plan?: Plan
  setup?: boolean
}
type AppContext = {
  v: Scope
  slot: number
  route: Route
  go: (screen: Screen, options?: Omit<Route, 'screen'>) => void
  back: () => void
  send: (c: Command) => Promise<boolean>
  remote?: Remote
  top: () => void
  reset: () => void
  switchUser: (u: User) => void
  alert: (m: string) => void
}
export const Context = createContext<AppContext | null>(null)
export const useApp = () => useContext(Context)!
export const useWide = () => useWindowDimensions().width >= 940
export const paths = {
  Today: 'M3 10 12 3 21 10V21H15V14H9V21H3Z',
  Journey: 'M3 5H21V21H3Z M7 3V7M17 3V7M3 10H21M7 14H9M14 14H16M7 17H9',
  Journal: 'M4 3H20V21H4Z M8 3V21M11 8H17M11 12H16',
  Us: 'M2 20V18Q2 14 8 14Q14 14 14 18V20M5 8a3 3 0 1 1 6 0a3 3 0 1 1 -6 0 M15 5Q21 8 15 11 M16 14Q22 14 22 20',
  next: 'M4 12H20M14 6L20 12 14 18',
  back: 'M20 12H4M10 6L4 12 10 18',
  plus: 'M12 4V20M4 12H20',
  check: 'M4 12L9 17 20 6',
  lock: 'M5 10H19V21H5Z M8 10V7A4 4 0 0 1 16 7V10M12 14V17',
  edit: 'M4 16 16 4 20 8 8 20H4Z M14 6 18 10',
  close: 'M5 5 19 19 M19 5 5 19',
  bell: 'M3 17H21L19 14V10A7 7 0 0 0 5 10V14Z M10 20Q12 23 14 20M12 2V3',
  switch: 'M3 8H20L16 4 M21 16H4L8 20',
}
export function Icon({
  name,
  color = C.ink,
  size = 20,
}: {
  name: keyof typeof paths
  color?: string
  size?: number
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={paths[name]}
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  )
}
export function T({
  children,
  size = 16,
  bold = false,
  mono = false,
  color = C.ink,
  style,
  heading = false,
}: {
  children: ReactNode
  size?: number
  bold?: boolean
  mono?: boolean
  color?: string
  style?: TextStyle
  heading?: boolean
}) {
  return (
    <Text
      accessibilityRole={heading ? 'header' : undefined}
      style={[
        {
          fontFamily: mono ? 'Mono' : bold ? 'Bold' : 'Regular',
          fontSize: size,
          lineHeight: Math.ceil(size * (size > 25 ? 1.08 : 1.4)),
          letterSpacing: mono ? 0.7 : bold ? -size * 0.043 : -0.15,
          color,
        },
        style,
      ]}
    >
      {children}
    </Text>
  )
}
export function Meta({
  children,
  color = C.sub,
}: {
  children: ReactNode
  color?: string
}) {
  return (
    <T size={12} color={color} mono style={{ textTransform: 'uppercase' }}>
      {children}
    </T>
  )
}
type Box = { children?: ReactNode; style?: ViewStyle; gap?: number }
export function Stack({ children, gap = 14, style }: Box) {
  return <View style={[{ gap }, style]}>{children}</View>
}
export function Row({
  children,
  gap = 12,
  style,
  wrap = false,
}: Box & { wrap?: boolean }) {
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap,
          flexWrap: wrap ? 'wrap' : 'nowrap',
        },
        style,
      ]}
    >
      {children}
    </View>
  )
}
export function Columns({ children, style }: Box) {
  const wide = useWide()
  return (
    <View
      style={[
        {
          flexDirection: wide ? 'row' : 'column',
          gap: wide ? 28 : 22,
          alignItems: 'flex-start',
        },
        style,
      ]}
    >
      {React.Children.toArray(children).map((child, i) => (
        <View
          key={i}
          style={
            wide ? { flex: i === 0 ? 1.18 : 1, minWidth: 0 } : { width: '100%' }
          }
        >
          {child}
        </View>
      ))}
    </View>
  )
}
export function Card({ children, style, gap = 16 }: Box) {
  return (
    <Stack
      gap={gap}
      style={{
        backgroundColor: C.card,
        borderWidth: 1,
        borderColor: C.line,
        padding: 20,
        ...style,
      }}
    >
      {children}
    </Stack>
  )
}
export function Tap({
  on,
  label,
  style,
  children,
  selected,
  disabled,
}: {
  on: () => void
  label?: string
  style?: ViewStyle
  children: ReactNode
  selected?: boolean
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={4}
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      onPress={on}
      disabled={disabled}
      style={({ pressed }) => [
        style,
        {
          minHeight: 44,
          justifyContent: 'center',
          opacity: disabled ? 0.55 : pressed ? 0.7 : 1,
        },
      ]}
    >
      {children}
    </Pressable>
  )
}
export function Button({
  children,
  on,
  tone = 'navy',
  icon,
  disabled,
}: {
  children: string
  on: () => void
  tone?: 'gold' | 'navy' | 'outline' | 'danger' | 'light'
  icon?: keyof typeof paths
  disabled?: boolean
}) {
  const bg = {
    gold: C.gold,
    navy: C.ink,
    outline: 'transparent',
    danger: C.rust,
    light: C.card,
  }[tone]
  const color = tone === 'navy' || tone === 'danger' ? C.white : C.ink
  return (
    <Tap
      on={on}
      label={children}
      disabled={disabled}
      style={{
        minHeight: 49,
        paddingHorizontal: 17,
        paddingVertical: 13,
        justifyContent: 'center',
        backgroundColor: bg,
        borderWidth: tone === 'outline' ? 1 : 0,
        borderColor: C.ink,
      }}
    >
      <Row style={{ justifyContent: 'center' }}>
        <T
          bold
          size={15}
          color={color}
          style={{ flexShrink: 1, letterSpacing: -0.3 }}
        >
          {children}
        </T>
        {icon && <Icon name={icon} color={color} size={18} />}
      </Row>
    </Tap>
  )
}
export function Link({
  children,
  on,
  light = false,
}: {
  children: string
  on: () => void
  light?: boolean
}) {
  return (
    <Tap
      label={children}
      on={on}
      style={{
        alignSelf: 'flex-start',
        minHeight: 44,
        justifyContent: 'center',
      }}
    >
      <T
        size={15}
        bold
        color={light ? C.white : C.ink}
        style={{ textDecorationLine: 'underline' }}
      >
        {children}
      </T>
    </Tap>
  )
}
export function Title({
  label,
  children,
  hint,
}: {
  label: string
  children: ReactNode
  hint?: string
}) {
  const wide = useWide()
  return (
    <Stack gap={10}>
      <Meta color={C.rust}>{label}</Meta>
      <T size={wide ? 43 : 33} bold heading>
        {children}
      </T>
      {hint && <T color={C.sub}>{hint}</T>}
    </Stack>
  )
}
export function Section({
  children,
  num,
}: {
  children: ReactNode
  num?: string
}) {
  return (
    <Row style={{ borderTopWidth: 1, borderColor: C.ink, paddingTop: 12 }}>
      {num && <Meta color={C.rust}>{num}</Meta>}
      <T size={21} bold style={{ flex: 1 }}>
        {children}
      </T>
    </Row>
  )
}
export function Field({
  label,
  value,
  set,
  placeholder,
  multi = false,
  secret = false,
  email = false,
}: {
  label: string
  value?: string
  set: (v: string) => void
  placeholder?: string
  multi?: boolean
  secret?: boolean
  email?: boolean
}) {
  const [focus, focusOn] = useState(false)
  return (
    <Stack gap={6}>
      <T bold size={15}>
        {label}
      </T>
      <TextInput
        secureTextEntry={secret}
        keyboardType={email ? 'email-address' : 'default'}
        autoCapitalize={email || secret ? 'none' : 'sentences'}
        autoCorrect={!(email || secret)}
        accessibilityLabel={label}
        placeholder={placeholder}
        placeholderTextColor="#667080"
        multiline={multi}
        value={value ?? ''}
        onChangeText={set}
        onFocus={() => focusOn(true)}
        onBlur={() => focusOn(false)}
        style={{
          fontFamily: 'Regular',
          fontSize: 16,
          color: C.ink,
          borderWidth: 2,
          borderColor: focus ? C.ink : C.line,
          backgroundColor: C.white,
          minHeight: multi ? 116 : 49,
          textAlignVertical: multi ? 'top' : 'center',
          padding: 12,
        }}
      />
    </Stack>
  )
}
export function Chip({
  children,
  on,
  active = false,
}: {
  children: string
  on: () => void
  active?: boolean
}) {
  return (
    <Tap
      on={on}
      label={children}
      selected={active}
      style={{
        minHeight: 44,
        justifyContent: 'center',
        paddingHorizontal: 13,
        paddingVertical: 8,
        backgroundColor: active ? C.ink : C.card,
        borderColor: active ? C.ink : C.line,
        borderWidth: 1,
      }}
    >
      <T size={14} bold color={active ? C.white : C.ink}>
        {children}
      </T>
    </Tap>
  )
}
export function Check({
  children,
  value,
  on,
}: {
  children: ReactNode
  value: boolean
  on: () => void
}) {
  return (
    <Tap
      label={typeof children === 'string' ? children : undefined}
      selected={value}
      on={on}
      style={{ minHeight: 44, justifyContent: 'center' }}
    >
      <Row>
        <View
          style={{
            backgroundColor: value ? C.olive : 'transparent',
            borderWidth: 1,
            borderColor: C.olive,
            width: 23,
            height: 23,
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          {value && <Icon name="check" color={C.white} size={17} />}
        </View>
        <View style={{ flex: 1 }}>
          {typeof children === 'string' ? <T>{children}</T> : children}
        </View>
      </Row>
    </Tap>
  )
}
export function Item({
  title,
  hint,
  label,
  on,
}: {
  title: string
  hint?: string
  label?: string
  on: () => void
}) {
  return (
    <Tap
      on={on}
      label={title}
      style={{ borderBottomWidth: 1, borderColor: C.line, paddingVertical: 15 }}
    >
      <Row>
        <Stack gap={5} style={{ flex: 1 }}>
          {label && <Meta color={C.olive}>{label}</Meta>}
          <T bold size={18}>
            {title}
          </T>
          {hint && (
            <T color={C.sub} size={14}>
              {hint}
            </T>
          )}
        </Stack>
        <Icon name="next" />
      </Row>
    </Tap>
  )
}
export function Private() {
  return (
    <Row gap={6}>
      <Icon name="lock" size={15} />
      <Meta>Only you</Meta>
    </Row>
  )
}
export function Logo() {
  return (
    <Row gap={10}>
      <View
        style={{
          backgroundColor: C.gold,
          paddingHorizontal: 6,
          paddingVertical: 1,
        }}
      >
        <T size={26} bold>
          12
        </T>
      </View>
      <T color={C.white} bold size={23}>
        Twelve
      </T>
    </Row>
  )
}
