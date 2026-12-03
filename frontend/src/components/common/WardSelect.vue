<script setup>
// Chọn phường/xã Hà Nội (spec 004 D1): MỘT ô thả xuống — bấm mở bảng có ô tìm theo tên và danh sách
// nhóm theo Phường / Xã. Người dùng chỉ thấy tên; giá trị gửi đi vẫn là MÃ phường. Dùng lại cho mọi form địa chỉ.
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  label: { type: String, required: true },
  wards: { type: Array, default: () => [] }, // [{ code, name }]
  error: { type: String, default: '' },
  required: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
  placeholder: { type: String, default: 'Chọn phường/xã' },
})
const model = defineModel({ type: String, default: '' })

const id = useId()
const listId = `${id}-list`
const root = ref(null)
const trigger = ref(null)
const search = ref(null)
const open = ref(false)
const term = ref('')
const active = ref(-1) // vị trí trong `items` đang được tô (điều khiển bằng phím)

// So khớp không dấu, không phân biệt hoa thường: "hoan kiem" tìm được "Hoàn Kiếm".
const normalize = (text) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

const collator = new Intl.Collator('vi')
const GROUPS = [
  { key: 'phuong', title: 'Phường', test: (n) => n.startsWith('Phường ') },
  { key: 'xa', title: 'Xã', test: (n) => n.startsWith('Xã ') },
  { key: 'khac', title: 'Khác', test: () => true },
]

const selected = computed(() => props.wards.find((w) => w.code === model.value) ?? null)

// Hàng hiển thị: tiêu đề nhóm (không chọn được) + phường. `items` chỉ gồm hàng chọn được, theo đúng thứ tự.
const rows = computed(() => {
  const q = normalize(term.value.trim())
  const matched = q
    ? props.wards.filter((w) => normalize(w.name).includes(q))
    : props.wards
  const buckets = GROUPS.map((g) => ({ ...g, wards: [] }))
  for (const w of matched) buckets.find((g) => g.test(w.name)).wards.push(w)
  const out = []
  if (!props.required && !q) out.push({ type: 'option', ward: null })
  for (const g of buckets) {
    if (!g.wards.length) continue
    out.push({ type: 'group', key: g.key, title: g.title, count: g.wards.length })
    g.wards.sort((a, b) => collator.compare(a.name, b.name)).forEach((ward) => out.push({ type: 'option', ward }))
  }
  return out
})
const items = computed(() => rows.value.filter((r) => r.type === 'option'))
const matchCount = computed(() => items.value.filter((r) => r.ward).length)
const optionId = (index) => `${id}-opt-${index}`
const indexOf = (row) => items.value.indexOf(row)

async function show() {
  if (props.disabled || open.value) return
  open.value = true
  term.value = ''
  active.value = Math.max(0, items.value.findIndex((r) => (r.ward?.code ?? '') === model.value))
  await nextTick()
  search.value?.focus()
  scrollActive()
}

function hide({ focusTrigger = true } = {}) {
  if (!open.value) return
  open.value = false
  if (focusTrigger) trigger.value?.focus()
}

function choose(row) {
  model.value = row.ward?.code ?? ''
  hide()
}

function scrollActive() {
  nextTick(() => document.getElementById(optionId(active.value))?.scrollIntoView?.({ block: 'nearest' }))
}

function move(step) {
  const n = items.value.length
  if (!n) return
  active.value = active.value < 0 ? 0 : (active.value + step + n) % n
  scrollActive()
}

function onSearchKey(event) {
  const keys = {
    ArrowDown: () => move(1),
    ArrowUp: () => move(-1),
    Home: () => { active.value = 0; scrollActive() },
    End: () => { active.value = items.value.length - 1; scrollActive() },
    Enter: () => items.value[active.value] && choose(items.value[active.value]),
    Escape: () => hide(),
    Tab: () => hide({ focusTrigger: false }),
  }
  const handler = keys[event.key]
  if (!handler) return
  // Home/End giữ hành vi con trỏ trong ô tìm khi đang gõ.
  if ((event.key === 'Home' || event.key === 'End') && term.value) return
  if (event.key !== 'Tab') event.preventDefault()
  handler()
}

function onTriggerKey(event) {
  if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
    event.preventDefault()
    show()
  }
}

watch(term, () => { active.value = items.value.length ? 0 : -1; scrollActive() })
watch(() => props.disabled, (value) => value && hide({ focusTrigger: false }))

// Bấm ra ngoài thì đóng.
function onDocPointer(event) {
  if (root.value && !root.value.contains(event.target)) hide({ focusTrigger: false })
}
watch(open, (value) => {
  if (value) document.addEventListener('pointerdown', onDocPointer)
  else document.removeEventListener('pointerdown', onDocPointer)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocPointer))

const describedBy = computed(() => (props.error ? `${id}-error` : undefined))
</script>

<template>
  <div ref="root" class="field ward-select" :class="{ 'field--invalid': error, 'ward-select--open': open }">
    <label :for="id">{{ label }}<span v-if="required" class="field__required" aria-hidden="true"> *</span></label>

    <div class="ward-select__control">
      <button
        :id="id"
        ref="trigger"
        type="button"
        class="ward-select__trigger"
        :value="model"
        :disabled="disabled"
        aria-haspopup="listbox"
        :aria-expanded="open ? 'true' : 'false'"
        :aria-controls="open ? listId : undefined"
        :aria-invalid="error ? 'true' : undefined"
        :aria-describedby="describedBy"
        @click="open ? hide() : show()"
        @keydown="onTriggerKey"
      >
        <AppIcon name="map-pin" :size="18" class="ward-select__lead" />
        <span class="ward-select__value" :class="{ 'ward-select__value--empty': !selected }">
          {{ selected ? selected.name : placeholder }}
        </span>
        <AppIcon name="chevron-down" :size="18" class="ward-select__chevron" />
      </button>

      <div v-if="open" class="ward-select__panel">
        <div class="ward-select__search">
          <AppIcon name="search" :size="16" class="ward-select__search-icon" />
          <input
            ref="search"
            v-model="term"
            type="text"
            role="combobox"
            autocomplete="off"
            :placeholder="`Tìm trong ${wards.length} phường/xã`"
            :aria-label="`Tìm — ${label}`"
            aria-autocomplete="list"
            aria-expanded="true"
            :aria-controls="listId"
            :aria-activedescendant="active >= 0 && items.length ? optionId(active) : undefined"
            @keydown="onSearchKey"
          />
        </div>

        <ul :id="listId" class="ward-select__list" role="listbox" :aria-label="label">
          <template v-for="row in rows" :key="row.type === 'group' ? `g-${row.key}` : (row.ward?.code ?? 'none')">
            <li v-if="row.type === 'group'" class="ward-select__group" role="presentation">
              <span>{{ row.title }}</span><span class="ward-select__count">{{ row.count }}</span>
            </li>
            <li
              v-else
              :id="optionId(indexOf(row))"
              class="ward-select__option"
              :class="{
                'is-active': indexOf(row) === active,
                'is-selected': (row.ward?.code ?? '') === model,
                'ward-select__option--none': !row.ward,
              }"
              role="option"
              :aria-selected="(row.ward?.code ?? '') === model ? 'true' : 'false'"
              @mousedown.prevent
              @mousemove="active = indexOf(row)"
              @click="choose(row)"
            >
              <span class="ward-select__name">{{ row.ward ? row.ward.name : placeholder }}</span>
            </li>
          </template>
          <li v-if="!matchCount" class="ward-select__empty" role="presentation">Không có phường/xã phù hợp</li>
        </ul>
      </div>
    </div>

    <p v-if="error" :id="`${id}-error`" class="field__error">{{ error }}</p>
  </div>
</template>

<style scoped>
.ward-select__control { position: relative; }

.ward-select__trigger {
  display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px 10px 14px;
  font: inherit; font-size: .9375rem; text-align: left; color: var(--text); cursor: pointer;
  background: var(--surface); border: 1px solid var(--border-strong); border-radius: var(--radius-sm);
  box-shadow: var(--shadow-sm); transition: border-color .15s, box-shadow .15s;
}
.ward-select__trigger:focus-visible, .ward-select--open .ward-select__trigger {
  outline: none; border-color: var(--brand); box-shadow: var(--focus-ring);
}
.ward-select__trigger:disabled { background: var(--surface-muted); color: var(--muted); cursor: not-allowed; }
.field--invalid .ward-select__trigger { border-color: var(--tone-danger-fg); }
.ward-select__lead { flex: none; color: var(--brand); }
.ward-select__value { flex: 1; min-width: 0; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ward-select__value--empty { font-weight: 400; color: var(--subtle); }
.ward-select__chevron { flex: none; color: var(--text-tertiary); transition: transform .15s; }
.ward-select--open .ward-select__chevron { transform: rotate(180deg); }

.ward-select__panel {
  position: absolute; z-index: 30; top: calc(100% + 4px); left: 0; right: 0; min-width: 300px;
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
  box-shadow: var(--shadow-lg); overflow: hidden;
}

.ward-select__search { position: relative; padding: 12px; border-bottom: 1px solid var(--border); }
.ward-select__search-icon { position: absolute; left: 24px; top: 50%; transform: translateY(-50%); color: var(--text-tertiary); }
.ward-select .ward-select__search input { padding-left: 36px; box-shadow: none; }

/* Không hiện mã phường cho người dùng — chỉ tên. */
.ward-select__group, .ward-select__option { display: flex; align-items: center; gap: 8px; padding: 0 16px; }
.ward-select__list { list-style: none; margin: 0; padding: 0; max-height: 300px; overflow-y: auto; overscroll-behavior: contain; }
.ward-select__group {
  position: sticky; top: 0; z-index: 1; min-height: 38px; justify-content: space-between;
  font-size: .8125rem; font-weight: 700; letter-spacing: .02em; text-transform: uppercase;
  color: var(--text); background: var(--brand-softer); border-bottom: 1px solid var(--border);
}
.ward-select__count { font-weight: 500; color: var(--muted); }
.ward-select__option {
  min-height: 42px; padding-left: 28px; font-size: .9rem; color: var(--text-secondary); cursor: pointer;
  border-bottom: 1px solid var(--border);
}
.ward-select__option:last-child { border-bottom: 0; }
.ward-select__option--none { padding-left: 16px; }
.ward-select__option--none .ward-select__name { color: var(--muted); }
.ward-select__option.is-active { background: var(--brand-soft); }
.ward-select__option.is-selected { color: var(--brand-strong); font-weight: 600; }
.ward-select__empty { padding: 20px 16px; text-align: center; color: var(--muted); font-size: .9rem; }
</style>
