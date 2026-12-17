import { describe, it, expect } from 'vitest'
import {
  CUSTOM_LINK_GROUPS,
  adminLinks,
  attachStoreLinks,
  linkGroups,
  mergeCustomAdminLinks,
  mergeCustomLinks,
} from './homeLinks'

/**
 * Journeys:
 *  - As the shop owner, I want a link I add in the admin to appear inside the
 *    category I picked, so that I do not need a developer for a new button.
 *  - As the shop owner, I want to add another WhatsApp admin to the Contact
 *    dropdown, so that customers can reach whoever is on shift.
 */

const customLink = (overrides = {}) => ({
  id: 'custom-abc',
  groupId: 'shop',
  icon: '🛍️',
  title: 'Restock form',
  desc: 'Reserve your next batch',
  href: 'https://example.com/restock',
  ...overrides,
})

describe('CUSTOM_LINK_GROUPS — where the owner may add links', () => {
  it('offers every link category plus the contact dropdown', () => {
    expect(CUSTOM_LINK_GROUPS.map((group) => group.id)).toEqual([
      ...linkGroups.map((group) => group.id),
      'contact',
    ])
  })
})

describe('mergeCustomLinks — placing added links into their category', () => {
  it('appends a custom link after the built-in links of its category', () => {
    const shop = mergeCustomLinks(linkGroups, [customLink()]).find((group) => group.id === 'shop')

    expect(shop.links.at(-1)).toEqual({
      id: 'custom-abc',
      icon: '🛍️',
      title: 'Restock form',
      desc: 'Reserve your next batch',
      href: 'https://example.com/restock',
      kind: 'external',
      isCustom: true,
    })
    expect(shop.links).toHaveLength(linkGroups.find((group) => group.id === 'shop').links.length + 1)
  })

  it('gives an icon-less link a default icon so the row stays aligned', () => {
    const shop = mergeCustomLinks(linkGroups, [customLink({ icon: '' })]).find(
      (group) => group.id === 'shop'
    )

    expect(shop.links.at(-1).icon).toBe('🔗')
  })

  it('ignores links saved against a category that no longer exists', () => {
    expect(mergeCustomLinks(linkGroups, [customLink({ groupId: 'retired' })])).toEqual(linkGroups)
  })

  it('leaves contact links out of the link categories', () => {
    expect(mergeCustomLinks(linkGroups, [customLink({ groupId: 'contact' })])).toEqual(linkGroups)
  })

  it('does not change the bundled groups it was given', () => {
    const before = linkGroups.find((group) => group.id === 'shop').links.length

    mergeCustomLinks(linkGroups, [customLink()])

    expect(linkGroups.find((group) => group.id === 'shop').links).toHaveLength(before)
  })
})

describe('mergeCustomAdminLinks — extra WhatsApp admins', () => {
  it('appends contact links to the admin dropdown', () => {
    const merged = mergeCustomAdminLinks(adminLinks, [
      customLink({ id: 'custom-wa', groupId: 'contact', title: 'Admin Bea', href: 'https://wa.me/63900' }),
      customLink(),
    ])

    expect(merged).toHaveLength(adminLinks.length + 1)
    expect(merged.at(-1)).toEqual({
      id: 'custom-wa',
      title: 'Admin Bea',
      href: 'https://wa.me/63900',
      isCustom: true,
    })
  })
})

/**
 * Journey: As a customer who wants stock that ships now, I want Jonina's
 * on-hand order store inside her "Admin / VR Jonina" contact, and to know that
 * "VR" means she is a Verified Reseller, so that I order from the real store.
 */
describe('VR Jonina on-hand order store', () => {
  const store = () => adminLinks.find((link) => link.id === 'vr-jonina-store')

  it('belongs to the Admin Jonina contact', () => {
    expect(store().attachTo).toBe('admin-jonina')
  })

  it('points to the VR Jonina store', () => {
    expect(store().href).toBe('https://vrjonina.pepweb.store')
  })

  it('is labelled Verified Reseller Jonina, with the vrjonina store name and on-hand orders', () => {
    expect(store().title).toBe('Verified Reseller Jonina')
    expect(store().desc).toMatch(/vrjonina/i)
    expect(store().desc).toMatch(/on-hand orders/i)
  })
})

describe('attachStoreLinks — folding a store into its admin row', () => {
  it('moves the store into its admin and drops it as a row of its own', () => {
    const rows = attachStoreLinks(adminLinks)
    const jonina = rows.find((row) => row.id === 'admin-jonina')

    expect(rows.map((row) => row.id)).not.toContain('vr-jonina-store')
    expect(jonina.stores.map((link) => link.id)).toEqual(['vr-jonina-store'])
  })

  it('leaves admins without a store untouched', () => {
    const rows = attachStoreLinks(adminLinks)

    expect(rows.find((row) => row.id === 'admin-phoebe')).toEqual(
      adminLinks.find((link) => link.id === 'admin-phoebe')
    )
  })

  it('drops a store whose admin is hidden instead of showing it alone', () => {
    const withoutJonina = adminLinks.filter((link) => link.id !== 'admin-jonina')

    expect(attachStoreLinks(withoutJonina).map((row) => row.id)).not.toContain('vr-jonina-store')
  })

  it('does not change the links it was given', () => {
    attachStoreLinks(adminLinks)

    expect(adminLinks.find((link) => link.id === 'admin-jonina').stores).toBeUndefined()
  })
})
