import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import WardSelect from '../WardSelect.vue'

const WARDS = [
  { code: '00070', name: 'Phường Hoàn Kiếm' },
  { code: '00004', name: 'Phường Ba Đình' },
  { code: '00300', name: 'Xã Đông Anh' },
]

let wrapper
afterEach(() => wrapper?.unmount())

const render = (props = {}) => {
  wrapper = mount(WardSelect, {
    props: { label: 'Phường/xã giao hàng', wards: WARDS, modelValue: '', ...props },
    attachTo: document.body,
  })
  return wrapper
}
const trigger = (w) => w.find('.ward-select__trigger')
const open = async (w) => { await trigger(w).trigger('click'); return w }
const names = (w) => w.findAll('[role="option"] .ward-select__name').map((o) => o.text())
const groups = (w) => w.findAll('.ward-select__group').map((g) => g.findAll('span').map((s) => s.text()).join(' '))
const search = (w) => w.find('.ward-select__search input')

describe('WardSelect', () => {
  it('một ô duy nhất: đóng thì không có ô tìm/danh sách; hiện tên phường đang chọn', () => {
    const w = render({ modelValue: '00004' })
    expect(w.find('select').exists()).toBe(false)
    expect(w.find('[role="listbox"]').exists()).toBe(false)
    expect(trigger(w).text()).toBe('Phường Ba Đình')
    expect(trigger(w).element.value).toBe('00004')
    expect(trigger(w).attributes('aria-expanded')).toBe('false')
  })

  it('chưa chọn: hiện chữ gợi ý', () => {
    expect(trigger(render()).text()).toBe('Chọn phường/xã')
  })

  it('mở: ô tìm được focus, nhóm Phường/Xã, sắp theo tên tiếng Việt; chọn phát ra MÃ và đóng', async () => {
    const w = await open(render({ required: true }))
    expect(document.activeElement).toBe(search(w).element)
    expect(groups(w)).toEqual(['Phường 2', 'Xã 1'])
    expect(names(w)).toEqual(['Phường Ba Đình', 'Phường Hoàn Kiếm', 'Xã Đông Anh'])
    await w.findAll('[role="option"]')[1].trigger('click')
    expect(w.emitted('update:modelValue')[0]).toEqual(['00070'])
    expect(w.find('[role="listbox"]').exists()).toBe(false)
  })

  it('không bắt buộc: có dòng "—" để bỏ chọn', async () => {
    const w = await open(render({ modelValue: '00070' }))
    expect(names(w)[0]).toBe('Chọn phường/xã')
    await w.findAll('[role="option"]')[0].trigger('click')
    expect(w.emitted('update:modelValue')[0]).toEqual([''])
  })

  it('tìm theo tên không dấu (kể cả đ/Đ); không hiện và không tìm theo mã', async () => {
    const w = await open(render({ required: true }))
    await search(w).setValue('hoan kiem')
    expect(names(w)).toEqual(['Phường Hoàn Kiếm'])
    await search(w).setValue('DONG')
    expect(names(w)).toEqual(['Xã Đông Anh'])
    expect(groups(w)).toEqual(['Xã 1'])
    await search(w).setValue('00004')
    expect(names(w)).toEqual([])
    expect(w.text()).not.toContain('00070')
  })

  it('không khớp gì: báo rõ', async () => {
    const w = await open(render())
    await search(w).setValue('khong-co')
    expect(w.find('.ward-select__empty').text()).toBe('Không có phường/xã phù hợp')
  })

  it('bàn phím: mũi tên di chuyển, Enter chọn, Esc đóng', async () => {
    const w = await open(render({ required: true }))
    const input = search(w)
    await input.trigger('keydown', { key: 'ArrowDown' })
    expect(input.attributes('aria-activedescendant')).toBe(w.findAll('[role="option"]')[1].attributes('id'))
    await input.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('update:modelValue')[0]).toEqual(['00070'])
    await open(w)
    await search(w).trigger('keydown', { key: 'Escape' })
    expect(w.find('[role="listbox"]').exists()).toBe(false)
    expect(w.emitted('update:modelValue')).toHaveLength(1)
  })

  it('bấm ra ngoài thì đóng', async () => {
    const w = await open(render())
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    await w.vm.$nextTick()
    expect(w.find('[role="listbox"]').exists()).toBe(false)
  })

  it('bị khóa: không mở', async () => {
    const w = await open(render({ disabled: true }))
    expect(w.find('[role="listbox"]').exists()).toBe(false)
  })

  it('lỗi hiện dưới ô, gắn aria', () => {
    const w = render({ error: 'Địa chỉ phải thuộc Hà Nội.' })
    expect(trigger(w).attributes('aria-invalid')).toBe('true')
    expect(w.find(`#${trigger(w).attributes('aria-describedby')}`).text()).toBe('Địa chỉ phải thuộc Hà Nội.')
  })
})
